import React, { useCallback, useEffect, useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";
import { Accelerometer } from "expo-sensors";
import { useKeepAwake } from "expo-keep-awake";

import {
  IDLE_ANNOUNCE_MS,
  INDOOR_REFRESH_MS,
  MAP_REFRESH_MS,
  ROOM_MAX_OBJECT_DIST_M,
  ROOM_MIN_CONFIDENCE,
  EMERGENCY_HOLD_MS,
  FIND_ATTEMPTS,
  USE_MAP_BY_DEFAULT,
  VISION_INTERVAL_MS,
} from "./src/config";
import { RoomMap } from "./src/indoorMap";
import { aheadAnnouncements, fetchIndoor, fetchNearby, MapFeature } from "./src/osm";
import { nearestObstacle, obstacleHaptic, obstaclePhrase } from "./src/obstacles";
import { findableList } from "./src/finder";
import { sendEmergency } from "./src/emergency";
import { commitNews, isNews, resetSmart } from "./src/smart";
import { StepDetector } from "./src/steps";
import { checkBackend, describe, Detection, detectObjects, readTextFromImage, transcribeAudio } from "./src/vision";
import { getRate, initAudio, Phrase, repeatLast, say, sayBatch, sayNow, setRate, silence, stopSpeaking } from "./src/speech";
import { parseCommand } from "./src/voice";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";

const INSTRUCTIONS =
  "Enxergar. Toque uma vez para iniciar ou pausar. Toque duas vezes para ouvir o que existe ao redor. " +
  "Toque e segure para trocar entre rua e ambiente fechado. " +
  "Deslize para cima para ler um texto. " +
  "Deslize para os lados para escolher um objeto pessoal e para baixo para procurá-lo. " +
  "Para dar um comando de voz, segure a tela com dois dedos, fale e solte. " +
  "Para pedir ajuda, segure a tela com três dedos.";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

export default function App() {
  useKeepAwake();

  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [camReady, setCamReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [indoor, setIndoor] = useState(!USE_MAP_BY_DEFAULT);
  const [status, setStatus] = useState("Toque na tela para começar.");
  const [lines, setLines] = useState<string[]>([]); // o que foi dito, também na tela

  const camRef = useRef<CameraView>(null);
  const busy = useRef(false);
  const finding = useRef(false); // Localizador de objetos pessoais em andamento
  const reading = useRef(false); // leitura de texto esperando a vez ou em andamento
  const findIdx = useRef(0);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useRef(false); // gravando um comando de voz
  const startP = useRef<Promise<void> | null>(null);
  const voiceActive = useRef(false); // gesto de dois dedos em andamento
  const voiceRef = useRef<{ start: () => void; stop: () => void }>({ start: () => {}, stop: () => {} });
  const lastSpokeAt = useRef(0);
  const intro = useRef(false);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);

  // Posição, direção e dados de mapa mais recentes
  const pos = useRef<{ lat: number; lon: number } | null>(null);
  const heading = useRef<number>(0);
  const features = useRef<MapFeature[]>([]);
  const lastDets = useRef<Detection[]>([]);
  const room = useRef(new RoomMap());

  const show = (texts: string[]) => setLines((old) => [...texts, ...old].slice(0, 4));

  // ---------- Permissões, áudio e instruções ----------
  useEffect(() => {
    (async () => {
      await initAudio();
      if (!camPerm?.granted) await requestCamPerm();
      await Location.requestForegroundPermissionsAsync();
    })();
  }, []);

  useEffect(() => {
    if (camPerm?.granted && !intro.current) {
      intro.current = true;
      sayNow(INSTRUCTIONS);
    }
  }, [camPerm?.granted]);

  // ---------- Bússola (sempre) ----------
  useEffect(() => {
    if (!running) return;
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      sub = await Location.watchHeadingAsync((h) => {
        heading.current = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      });
    })();
    return () => sub?.remove();
  }, [running]);

  // ---------- GPS contínuo (só na rua; dentro de prédios gasta bateria e não ajuda) ----------
  useEffect(() => {
    if (!running || indoor) return;
    let sub: Location.LocationSubscription | undefined;
    (async () => {
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3 },
        (loc) => {
          pos.current = { lat: loc.coords.latitude, lon: loc.coords.longitude };
          // Andando: o rumo do GPS é mais confiável que a bússola
          if (loc.coords.heading != null && loc.coords.heading >= 0 && (loc.coords.speed ?? 0) > 0.8) {
            heading.current = loc.coords.heading;
          }
        }
      );
    })();
    return () => sub?.remove();
  }, [running, indoor]);

  // ---------- Passos (só dentro de casa): alimenta o mapa da sala ----------
  useEffect(() => {
    if (!running || !indoor) return;
    const det = new StepDetector();
    Accelerometer.setUpdateInterval(25);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      if (det.push(x, y, z, Date.now())) room.current.addStep(heading.current);
    });
    return () => sub.remove();
  }, [running, indoor]);

  // ---------- Pontos do OpenStreetMap (rua OU ambiente fechado) ----------
  useEffect(() => {
    if (!running) return;
    const refresh = async () => {
      if (indoor) {
        // Dentro de prédios não há fluxo contínuo de GPS: pega uma posição aproximada de vez em quando.
        const loc =
          (await withTimeout(
            Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
            6000
          ).catch(() => null)) ?? (await Location.getLastKnownPositionAsync().catch(() => null));
        if (loc) pos.current = { lat: loc.coords.latitude, lon: loc.coords.longitude };
      }
      if (!pos.current) return;
      features.current = indoor
        ? await fetchIndoor(pos.current.lat, pos.current.lon)
        : await fetchNearby(pos.current.lat, pos.current.lon);
    };
    features.current = [];
    refresh();
    const id = setInterval(refresh, indoor ? INDOOR_REFRESH_MS : MAP_REFRESH_MS);
    return () => clearInterval(id);
  }, [running, indoor]);

  // ---------- Loop principal: mapa + câmera ----------
  const tick = useCallback(async () => {
    if (busy.current || finding.current || reading.current || !camRef.current || !camReady) return;
    busy.current = true;
    try {
      const phrases: Phrase[] = [];
      const candidates: Detection[] = []; // objetos "novos" a falar (modo silencioso inteligente)

      // 1) Avisos do mapa (poste a 200 m, faixa de pedestres; portas e elevadores dentro de prédios)
      if (pos.current) {
        aheadAnnouncements(features.current, pos.current.lat, pos.current.lon, heading.current, 2, indoor).forEach(
          (a) => phrases.push({ text: a.text, key: a.key })
        );
      }

      // 2) Foto -> backend
      let base64: string | undefined;
      try {
        const photo = await camRef.current.takePictureAsync({
          base64: true,
          quality: 0.5,
          skipProcessing: true,
          shutterSound: false,
        } as any);
        base64 = photo?.base64;
      } catch (e: any) {
        setStatus("Erro na câmera: " + (e?.message ?? e));
        await say("Não consegui usar a câmera.", "erro-camera");
        return;
      }

      if (base64) {
        let dets: Detection[];
        try {
          dets = await detectObjects(base64, indoor);
        } catch (e: any) {
          const why = e?.name === "AbortError" ? "sem resposta (confira o IP em config.ts)" : e?.message ?? String(e);
          setStatus("Servidor: " + why);
          await say("Sem conexão com o servidor.", "erro-rede");
          return;
        }
        lastDets.current = dets;

        // 2a) Ambiente fechado: guarda os objetos fixos no mapa da sala
        if (indoor) {
          for (const d of dets) {
            if (
              d.static &&
              d.distance_m != null &&
              d.distance_m <= ROOM_MAX_OBJECT_DIST_M &&
              d.confidence >= ROOM_MIN_CONFIDENCE
            ) {
              room.current.observe(d.label, d.distance_m, d.angle_deg, heading.current);
            }
          }
        }

        // 2b) Fala os mais próximos
        const sorted = [...dets].sort((a, b) => (a.distance_m ?? 99) - (b.distance_m ?? 99));
        let danger = false;
        for (const d of sorted.slice(0, 4)) {
          const { key, text } = describe(d);
          if (d.danger) {
            danger = true;
            phrases.unshift({ text: `Atenção! ${text}`, key, urgent: true });
          } else if (isNews(d)) {
            phrases.push({ text, key });
            candidates.push(d);
          }
        }
        if (danger) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

        // 2c) Obstáculo muito perto: aviso urgente + vibração indicando o lado
        const obstacle = nearestObstacle(dets);
        if (obstacle) {
          phrases.unshift(obstaclePhrase(obstacle));
          obstacleHaptic(obstacle);
        }

        setStatus(
          sorted.length
            ? `${sorted.length} objeto(s): ${sorted.slice(0, 3).map((d) => d.label.replace(/^(um|uma) /, "")).join(", ")}`
            : "Nenhum objeto conhecido à frente"
        );

        // Silêncio total confunde: avisa de vez em quando que nada foi reconhecido.
        if (!phrases.length && !sorted.length && Date.now() - lastSpokeAt.current > IDLE_ANNOUNCE_MS) {
          phrases.push({ text: "Não reconheço nenhum objeto à frente.", key: "nada" });
        }
      }

      if (phrases.length) {
        const spoke = await sayBatch(phrases);
        if (spoke) {
          candidates.forEach((d) => commitNews(d));
          lastSpokeAt.current = Date.now();
          show(phrases.map((p) => p.text));
        }
      }
    } finally {
      busy.current = false;
    }
  }, [indoor, camReady]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(tick, VISION_INTERVAL_MS);
    tick();
    return () => clearInterval(id);
  }, [running, tick]);

  // ---------- Gestos (a tela inteira é um botão grande) ----------
  const toggleRun = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (running) {
      setRunning(false);
      stopSpeaking();
      setStatus("Pausado. Toque para continuar.");
      sayNow("Pausado.");
      return;
    }
    setRunning(true);
    setStatus("Verificando o servidor...");
    sayNow(indoor ? "Modo ambiente fechado ativado." : "Modo rua ativado.");
    const ok = await checkBackend();
    if (ok) {
      setStatus("Descrevendo o ambiente...");
    } else {
      setStatus("Servidor inacessível: confira BACKEND_URL em config.ts e o Wi-Fi.");
      sayNow("Não consegui conectar ao servidor. Verifique o endereço e a rede Wi-Fi.");
    }
  };

  const toggleMode = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const next = !indoor;
    setIndoor(next);
    room.current.reset();
    resetSmart();
    features.current = [];
    lastDets.current = [];
    sayNow(
      next
        ? "Modo ambiente fechado. Vou avisar móveis, eletrodomésticos, pessoas, e montar um mapa da sala enquanto você anda."
        : "Modo rua. Vou avisar pessoas, veículos, semáforos, e o que existe no mapa à frente."
    );
  };

  /** Toque duplo: resume tudo o que o app sabe sobre o entorno. */
  const describeAround = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const parts: string[] = [];

    if (indoor) {
      const r = room.current.describeAround(heading.current, 5);
      if (r) parts.push(r);
    }
    if (pos.current) {
      aheadAnnouncements(features.current, pos.current.lat, pos.current.lon, heading.current, 3, indoor).forEach((a) =>
        parts.push(a.text)
      );
    }
    if (!indoor || !parts.length) {
      const near = [...lastDets.current]
        .sort((a, b) => (a.distance_m ?? 99) - (b.distance_m ?? 99))
        .slice(0, 3)
        .map((d) => describe(d).text);
      parts.push(...near);
    }

    const text = parts.length
      ? parts.join(" ")
      : running
      ? "Ainda não reconheci nada. Aponte a câmera para a frente e ande devagar."
      : "Toque uma vez para iniciar.";
    show([text]);
    sayNow(text, true);
  };

  /** Deslizar para cima: tira uma foto em boa qualidade e lê o texto em voz alta. */
  const readTextRef = useRef<() => void>(() => {});
  // Emergência: segurar 3 dedos na tela por EMERGENCY_HOLD_MS (ou dizer "socorro")
  const emergencyRef = useRef<() => void>(() => {});
  const emergencyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const armEmergency = () => {
    if (emergencyTimer.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    emergencyTimer.current = setTimeout(() => {
      emergencyTimer.current = null;
      emergencyRef.current();
    }, EMERGENCY_HOLD_MS);
  };
  const clearEmergency = () => {
    if (emergencyTimer.current) clearTimeout(emergencyTimer.current);
    emergencyTimer.current = null;
  };
  const findRef = useRef<{ search: () => void; select: (dir: 1 | -1) => void }>({
    search: () => {},
    select: () => {},
  });
  const pan = useRef(
    PanResponder.create({
      // Captura só deslizes (o toque comum continua com o botão da tela)
      onMoveShouldSetPanResponderCapture: (_, g) =>
        g.numberActiveTouches >= 2 || // dois dedos: voz; três dedos: emergência
        (Math.abs(g.dy) > 25 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5) ||
        (Math.abs(g.dx) > 25 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5),
      onPanResponderGrant: (_, g) => {
        if (g.numberActiveTouches >= 3) armEmergency();
        else if (g.numberActiveTouches === 2) {
          voiceActive.current = true;
          voiceRef.current.start();
        }
      },
      onPanResponderMove: (_, g) => {
        if (g.numberActiveTouches >= 3) {
          if (!voiceActive.current) armEmergency();
        } else clearEmergency();
      },
      onPanResponderTerminate: () => {
        clearEmergency();
        if (voiceActive.current) {
          voiceActive.current = false;
          voiceRef.current.stop();
        }
      },
      onPanResponderRelease: (_, g) => {
        clearEmergency();
        if (voiceActive.current) {
          voiceActive.current = false;
          voiceRef.current.stop();
          return;
        }
        if (Math.abs(g.dy) >= Math.abs(g.dx)) {
          if (g.dy < -100) readTextRef.current(); // cima: ler texto
          else if (g.dy > 100) findRef.current.search(); // baixo: procurar objeto
        } else if (g.dx > 100) findRef.current.select(1); // direita: próximo objeto
        else if (g.dx < -100) findRef.current.select(-1); // esquerda: objeto anterior
      },
    })
  ).current;
  const readText = async () => {
    if (!camRef.current || !camReady) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    sayNow("Lendo o texto. Mantenha o celular parado.");
    reading.current = true; // impede um novo ciclo de detecção enquanto espera a vez
    for (let i = 0; i < 60 && busy.current; i++) await new Promise((r) => setTimeout(r, 200));
    if (busy.current) {
      reading.current = false;
      sayNow("Estou ocupado. Tente de novo.");
      return;
    }
    busy.current = true;
    try {
      const photo = await camRef.current.takePictureAsync({
        base64: true,
        quality: 0.9,
        shutterSound: false,
      } as any);
      if (!photo?.base64) throw new Error("sem imagem");
      const text = (await readTextFromImage(photo.base64)).trim();
      const out = text ? text.slice(0, 1500) : "Não encontrei texto. Aproxime a câmera e tente de novo.";
      show([out]);
      sayNow(out, true);
    } catch (e: any) {
      setStatus("Leitura: " + (e?.name === "AbortError" ? "sem resposta do servidor" : e?.message ?? e));
      sayNow("Não consegui ler o texto.");
    } finally {
      reading.current = false;
      busy.current = false;
    }
  };
  readTextRef.current = readText;

  /** Deslizar para os lados: escolhe qual objeto pessoal procurar. */
  const selectFind = (dir: 1 | -1) => {
    const list = findableList();
    findIdx.current = (findIdx.current + dir + list.length) % list.length;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sayNow(`Procurar: ${list[findIdx.current].name}. Deslize para baixo para procurar.`);
  };

  /** Deslizar para baixo: fotografa em sequência enquanto o usuário gira o celular, até achar o objeto. */
  const searchObject = async () => {
    if (!camRef.current || !camReady) return;
    if (finding.current) {
      finding.current = false; // deslizar de novo cancela
      sayNow("Busca cancelada.");
      return;
    }
    const target = findableList()[findIdx.current];
    finding.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    sayNow(`Procurando ${target.name}. Gire o celular devagar.`);
    try {
      for (let i = 0; i < FIND_ATTEMPTS && finding.current; i++) {
        for (let w = 0; w < 25 && busy.current; w++) await sleep(200);
        if (busy.current) continue;
        busy.current = true;
        let found: Detection | undefined;
        try {
          const photo = await camRef.current.takePictureAsync({
            base64: true,
            quality: 0.5,
            skipProcessing: true,
            shutterSound: false,
          } as any);
          if (photo?.base64) found = (await detectObjects(photo.base64, indoor, target.cls))[0];
        } finally {
          busy.current = false;
        }
        if (found && finding.current) {
          const text = `Achei ${describe(found).text}`;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          show([text]);
          sayNow(text, true);
          return;
        }
        await sleep(1500);
      }
      if (finding.current) sayNow(`Não achei ${target.name}. Tente de novo, com mais luz ou de outro ângulo.`);
    } catch (e: any) {
      setStatus("Busca: " + (e?.name === "AbortError" ? "sem resposta do servidor" : e?.message ?? e));
      sayNow("Não consegui procurar. Verifique a conexão com o servidor.");
    } finally {
      finding.current = false;
    }
  };
  findRef.current = { search: searchObject, select: selectFind };

  /** Abre a mensagem de emergência (WhatsApp/SMS) com a localização. A pessoa só toca em enviar. */
  const triggerEmergency = async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    sayNow("Abrindo a mensagem de emergência com a sua localização. Toque em enviar.");
    const r = await sendEmergency(pos.current);
    if (r === "no-contact") sayNow("Contato de emergência não configurado. Defina o número no arquivo config.");
    else if (r === "error") sayNow("Não consegui abrir o aplicativo de mensagens.");
  };
  emergencyRef.current = triggerEmergency;

  // ---------- Comandos de voz: segurar com dois dedos, falar e soltar ----------
  const handleVoice = (text: string) => {
    const cmd = parseCommand(text);
    if (!cmd) {
      sayNow(text ? `Não entendi: ${text}.` : "Não ouvi nada. Tente de novo.");
      return;
    }
    switch (cmd.type) {
      case "describe":
        describeAround();
        break;
      case "repeat":
        if (!repeatLast()) sayNow("Ainda não tenho nada para repetir.");
        break;
      case "read":
        readText();
        break;
      case "slower":
      case "faster": {
        const r = setRate(getRate() + (cmd.type === "faster" ? 0.2 : -0.2));
        sayNow(r <= 0.6 ? "Esta já é a voz mais lenta." : r >= 1.6 ? "Esta já é a voz mais rápida." : cmd.type === "faster" ? "Falando mais rápido." : "Falando mais devagar.");
        break;
      }
      case "stop":
        silence(60000); // alertas de perigo continuam; sem fala de confirmação
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case "outdoor":
      case "indoor":
        if (indoor === (cmd.type === "indoor")) sayNow("Já estou nesse modo.");
        else toggleMode();
        break;
      case "start":
        if (running) sayNow("Já está ativo.");
        else toggleRun();
        break;
      case "pause":
        if (running) toggleRun();
        else sayNow("Já está pausado.");
        break;
      case "find":
        findIdx.current = cmd.index;
        searchObject();
        break;
      case "emergency":
        triggerEmergency();
        break;
      case "help":
        sayNow(
          "Você pode dizer: descreva o ambiente, repita, leia o texto, fale mais devagar, fale mais rápido, pare de falar, " +
            "modo rua, ambiente fechado, procure o celular, iniciar, pausar ou socorro."
        );
        break;
    }
  };

  const startListening = () => {
    if (recording.current) return;
    recording.current = true;
    stopSpeaking(); // para a voz do app, senão ela entra na gravação
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    startP.current = (async () => {
      try {
        const perm = await AudioModule.requestRecordingPermissionsAsync();
        if (!perm.granted) throw new Error("sem permissão do microfone");
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      } catch (e: any) {
        recording.current = false;
        setStatus("Microfone: " + (e?.message ?? e));
        sayNow("Não consegui usar o microfone.");
      }
    })();
  };

  const stopListening = async () => {
    await startP.current;
    if (!recording.current) return;
    recording.current = false;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!uri) throw new Error("sem áudio");
      handleVoice((await transcribeAudio(uri)).trim());
    } catch (e: any) {
      setStatus("Voz: " + (e?.name === "AbortError" ? "sem resposta do servidor" : e?.message ?? e));
      sayNow("Não consegui entender. Tente de novo.");
    }
  };
  voiceRef.current = { start: startListening, stop: stopListening };

  // Toque simples espera um instante para saber se vem um segundo toque.
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 350) {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = null;
      lastTap.current = 0;
      describeAround();
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      toggleRun();
    }, 360);
  };

  if (!camPerm?.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.big}>Precisamos da câmera para funcionar.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container} {...pan.panHandlers}>
      <CameraView
        ref={camRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        onCameraReady={() => setCamReady(true)}
      />

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onTap}
        onLongPress={toggleMode}
        accessibilityRole="button"
        accessibilityLabel="Toque para iniciar ou pausar. Dois toques descrevem o ambiente. Toque longo troca entre rua e ambiente fechado. Deslizar para cima lê um texto. Deslizar para os lados escolhe um objeto pessoal e para baixo procura o objeto. Dois dedos seguram para dar um comando de voz."
      />

      <View style={styles.banner} pointerEvents="none">
        <Text style={styles.mode}>{indoor ? "AMBIENTE FECHADO" : "RUA"}</Text>
        <Text style={styles.big}>{running ? "● Ativo" : "❚❚ Pausado"}</Text>
        <Text style={styles.small}>{status}</Text>
        {lines.map((l, i) => (
          <Text key={i} style={[styles.line, { opacity: 1 - i * 0.22 }]} numberOfLines={2}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  center: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", padding: 24 },
  banner: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 24,
    paddingBottom: 48,
    backgroundColor: "rgba(0,0,0,0.75)",
  },
  mode: { color: "#7dd3fc", fontSize: 16, fontWeight: "700", letterSpacing: 1 },
  big: { color: "#fff", fontSize: 32, fontWeight: "800", marginVertical: 4 },
  small: { color: "#d4d4d8", fontSize: 18 },
  line: { color: "#fff", fontSize: 20, fontWeight: "600", marginTop: 8 },
});

