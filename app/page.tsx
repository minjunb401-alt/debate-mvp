"use client";

import { useEffect, useRef, useState } from "react";

type Message = {
  role: "user" | "model";
  parts: { text: string }[];
};

type JudgeTimelineItem =
  | {
      kind: "turn";
      side: "찬성" | "반대";
      roundLabel: string;
      text: string;
    }
  | {
      kind: "objection";
      bySide: "찬성" | "반대";
      targetSide: "찬성" | "반대";
      reason: string;
      accepted: boolean;
      rulingTitle: string;
      judgeComment: string;
    };

type JudgeVerdict = {
  winner: "찬성" | "반대";
  proScore: number;
  conScore: number;
  verdictTitle: string;
  proAnalysis: string;
  conAnalysis: string;
  finalRuling: string;
};

type TopicItem = {
  id: string;
  title: string;
  factSheet: string;
};

// Web Speech API 타입 정의
interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}
interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const MAX_INPUT_LENGTH = 1000;
const MAX_OBJECTION_LENGTH = 300;

const RANDOM_TOPICS: string[] = [
  "헤어진 전 애인이 선물해 준 고가의 노트북이나 명품을 계속 사용하는 것은 허용되는가?",
  "연인의 휴대폰에 내 이름이 애칭이 아닌 '성+이름(풀네임)'으로 저장되어 있다면 서운해할 일인가?",
  "연인 사이에 실시간 위치 공유 앱을 켜두는 것은 신뢰의 표현으로 권장해야 하는가?",
  "썸 타던 상대에게 애프터 거절을 당했을 때, 지난 데이트 비용의 더치페이 정산을 요구하는 것은 정당한가?",
  "연인이 나의 가장 친한 동성 친구와 단둘이 한밤중에 편의점 앞 맥주를 마시는 것은 허용되는가?",
  "연애 상담과 카톡 답장을 AI에게 그대로 받아서 보내는 것은 연인에 대한 기만행위인가?",
  "결혼 전 서로의 정확한 통장 잔고와 대출 내역은 반드시 100% 공개해야 하는가?",
  "환승 이별과 잠수 이별 중, 아무 말 없이 사라지는 '잠수 이별'이 더 최악인가?",
  "술자리에서 안주는 젓가락도 안 대고 술만 마신 친구는 1/N 정산에서 안주 값을 빼주어야 하는가?",
  "단톡방에서 평소엔 읽씹하다가 자기 청첩장이나 부탁할 일이 생길 때만 연락하는 친구는 손절해야 하는가?",
  "100만 원을 빌려간 뒤 1년 넘게 갚지 않으면서 SNS에 해외여행 사진을 올리는 친구는 공개 저격해도 되는가?",
  "약속 시간에 매번 20분씩 늦으면서 도착할 때마다 커피 한 잔씩 사 오면 지각이 면제된다고 보는가?",
  "조별과제에서 말은 친절하지만 일은 1도 안 하는 팀원보다, 성격은 개차반이지만 혼자 다 캐리하는 팀원이 나은가?",
  "친구와 동업해서 대박 날 확률 50% vs 평생 남남으로 평범하게 살기, 친구와 동업을 해야 하는가?",
  "남녀 사이에 단둘이 1박 2일 여행을 가도 아무 일 없는 '순수한 찐친'은 존재할 수 있는가?",
  "축의금 5만 원을 내고 호텔 뷔페 식권을 받아 두 접시 이상 먹는 것은 하객으로서 민폐인가?",
  "내가 하는 모든 거짓말이 실시간 자막으로 머리 위에 뜨기 vs 타인의 속마음이 24시간 확성기처럼 들리기, 전자를 택해야 하는가?",
  "내 가장 치욕스러운 흑역사 영상이 전국 뉴스에 생중계되는 대신 현금 50억 원을 받는다면 수락해야 하는가?",
  "평생 스마트폰 데이터 속도가 3G로 고정되기 vs 평생 모든 기기의 배터리 최대치가 15%로 고정되기, 3G 고정을 택해야 하는가?",
  "매달 1,000만 원을 받는 대신 매일 아침 눈을 뜰 때마다 대한민국 랜덤한 지역에서 깨어난다면 수락해야 하는가?",
  "평생 모든 음식이 미지근한 온도로만 나오기 vs 평생 모든 의자가 3도씩 기울어져 있기, 미지근한 음식을 택해야 하는가?",
  "100% 확률로 1억 원 받기 vs 50% 확률로 100억 원 받기, 인생을 걸고 50% 도박을 택해야 하는가?",
  "평생 밤에 잠을 2시간만 자도 멀쩡한 체력 갖기 vs 먹어도 절대 살이 찌지 않는 체질 갖기, 2시간 수면 체력을 택해야 하는가?",
  "10년 전 과거로 기억을 유지한 채 돌아가기 vs 10년 뒤 미래의 로또 번호와 주식 차트를 1분간 보고 오기, 과거 회귀를 택해야 하는가?",
  "엘리베이터에 타자마자 닫힘 버튼을 연타하는 행동은 사회생활의 효율적 매너로 인정해야 하는가?",
  "카톡 한 문장을 보내면 되는데 5글자씩 끊어서 10개 연속으로 보내는 사람에게 자제를 요청하는 것은 정당한가?",
  "카페에서 음료 한 잔만 시켜놓고 콘센트를 꽂은 채 4시간 이상 노트북 작업을 하는 것은 영업 방해에 해당하는가?",
  "배달 음식을 시킬 때 배달비 4,000원을 내느니 왕복 30분을 걸어가서 직접 포장해 오는 것이 합리적인가?",
  "영화관에서 엔딩 크레딧이 올라갈 때 불이 켜지기 전까지는 자리를 지키며 여운을 즐기는 것이 기본 예절인가?",
  "주말 약속이 당일 아침에 갑자기 취소되었을 때, 내심 기분이 좋다면 그것은 진정한 친구 관계가 아니라는 증거인가?",
  "연인의 과거 연애 횟수와 전 애인의 얼굴은 서로 솔직하게 오픈하는 것이 관계에 도움이 되는가?",
  "데이트 중 연인이 전 애인과 자주 가던 맛집에 나를 데려갔다면 기분 나빠할 정당한 이유가 되는가?",
  "기념일 선물로 상대가 몰래 준비한 서프라이즈 선물보다, 원하는 물건 링크를 받아 결제해 주는 것이 더 나은가?",
  "연인과 심하게 다툰 뒤 연락을 끊고 하루 이상 혼자만의 동굴로 들어가는 행동은 이별 사유가 되는가?",
  "결혼식 사회나 축가를 친한 친구에게 부탁했을 때, 별도의 사례비 대신 식권과 답례품만 챙겨줘도 충분한가?",
  "단체 회식이나 모임에서 계산할 때, 일행 몰래 자기 카드 포인트를 적립하거나 기프티콘을 써서 차액을 챙기는 것은 비매너인가?",
  "친한 친구가 내가 극도로 싫어하는 사람과 단둘이 친하게 지낸다면 그 친구와도 거리를 두어야 하는가?",
  "생일 선물을 카카오톡 선물하기로 주고받을 때, 내가 받은 금액과 정확히 똑같은 가격대의 선물로 돌려주는 것이 예의인가?",
  "직장 상사나 선배가 퇴근 후 개인 SNS 계정에 팔로우를 걸어왔을 때, 거절하거나 차단하는 것은 사회생활 결격인가?",
  "여행 계획을 짤 때 아무 의견도 안 내고 '난 다 좋아'라고 해놓고, 막상 현장에서 불평하는 친구는 다음 여행에서 배제해야 하는가?",
  "평생 인터넷 검색 기록이 가족과 친구에게 실시간 공개되기 vs 평생 은행 계좌 입출금 내역이 실시간 공개되기, 검색 기록 공개를 택해야 하는가?",
  "내가 기침할 때마다 주변 10m 이내 모든 사람이 동시에 방귀를 뀌기 vs 내가 웃을 때마다 코에서 비눗방울이 10초간 나오기, 전자를 택해야 하는가?",
  "평생 모든 영화를 스포일러 당한 상태로 보기 vs 평생 모든 드라마·웹툰을 마지막 회 직전 화까지만 보기, 스포일러 당하고 보기를 택해야 하는가?",
  "100억 원을 받는 대신 평생 본인의 이름과 별명을 포함해 '나, 저, 내, 제' 같은 1인칭 대명사를 절대 말할 수 없다면 수락해야 하는가?",
  "평생 여름 모기에게 절대 물리지 않는 체질 갖기 vs 평생 겨울 정전기와 수족냉증이 완전히 사라지는 체질 갖기, 모기 면역을 택해야 하는가?",
  "뷔페에 갔을 때 본전을 뽑기 위해 비싼 고기와 회 위주로 공략하는 것은 현명한 소비 전략인가?",
  "대중교통에서 임산부 배려석이 비어 있을 때, 일반인이 앉아 있다가 임산부가 오면 비켜주는 방식으로 이용해도 되는가?",
  "맛집 앞에서 1시간 이상 줄을 서서 기다리는 것은 비합리적인 시간 낭비인가?",
  "헬스장이나 독서실에 등록만 해놓고 거의 안 가는 사람은 업체 매출을 올려주는 고마운 기부천사로 봐야 하는가?",
  "내일 당장 지구가 멸망한다면, 오늘 밤 다이어트와 건강 관리를 포기하고 평생 참아온 폭식을 해야 하는가?",
];

const JUDGE_TURN_OPTIONS = [4, 6, 8, 10] as const;

function buildJudgeTurnOrder(
  totalTurns: number
): { side: "찬성" | "반대"; roundLabel: string }[] {
  return Array.from({ length: totalTurns }, (_, i) => {
    const side: "찬성" | "반대" = i % 2 === 0 ? "찬성" : "반대";
    const roundNum = Math.floor(i / 2) + 1;
    const isFinal = i >= totalTurns - 2;
    const roundLabel = isFinal
      ? `${roundNum}라운드 최후변론`
      : side === "찬성"
      ? `${roundNum}라운드 주장`
      : `${roundNum}라운드 반박`;

    return { side, roundLabel };
  });
}

function playObjectionSlamSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.28);
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);

    const bufferSize = Math.floor(ctx.sampleRate * 0.14);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.028));
    }
    const noise = ctx.createBufferSource();
    const noiseGain = ctx.createGain();
    noise.buffer = noiseBuffer;
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.14);
    noise.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
  } catch {
    // 오디오 재생 차단 시 무시
  }
}

export default function DebateArena() {
  const [step, setStep] = useState<"intro" | "lobby" | "debate">("intro");
  const [gameMode, setGameMode] = useState<"1v1_heated" | "judge_mode">("1v1_heated");

  const [topicInput, setTopicInput] = useState("");
  const [isRolling, setIsRolling] = useState(false);
  const [generatingTopic, setGeneratingTopic] = useState(false);

  const [activeTopic, setActiveTopic] = useState<TopicItem>({
    id: "",
    title: "",
    factSheet: "",
  });
  const [userSide, setUserSide] = useState<"찬성" | "반대">("찬성");
  const [aiPersona, setAiPersona] = useState<"jihoon" | "eunha">("jihoon");

  // 1:1 과몰입 모드 상태
  const [history, setHistory] = useState<Message[]>([]);
  const [round, setRound] = useState(1);
  const [heatedEnding, setHeatedEnding] = useState<string | null>(null);

  // AI 판사 모드 상태
  const [judgeMaxTurns, setJudgeMaxTurns] = useState<number>(4);
  const [judgeTimeline, setJudgeTimeline] = useState<JudgeTimelineItem[]>([]);
  const [objectionUsed, setObjectionUsed] = useState<{ 찬성: boolean; 반대: boolean }>({
    찬성: false,
    반대: false,
  });
  const [showObjectionBox, setShowObjectionBox] = useState(false);
  const [objectionReason, setObjectionReason] = useState("");
  const [objectionCutIn, setObjectionCutIn] = useState<{
    bySide: "찬성" | "반대";
    targetSide: "찬성" | "반대";
  } | null>(null);
  const [judgment, setJudgment] = useState<JudgeVerdict | null>(null);

  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(180);
  const [showFactSheet, setShowFactSheet] = useState(true);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  // 마이크 음성 인식 상태
  const [listeningTarget, setListeningTarget] = useState<"main" | "objection" | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const baseTextRef = useRef<string>("");

  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const cutInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const MAX_ROUNDS = 4;
  const aiSide = userSide === "찬성" ? "반대" : "찬성";
  const judgeTurnOrder = buildJudgeTurnOrder(judgeMaxTurns);

  const completedJudgeTurns = judgeTimeline.filter((item) => item.kind === "turn");

  const isDebateFinished =
    gameMode === "1v1_heated"
      ? round > MAX_ROUNDS
      : completedJudgeTurns.length >= judgeTurnOrder.length;

  useEffect(() => {
    if (step !== "debate" || isDebateFinished || loading) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, isDebateFinished, loading]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, judgeTimeline, heatedEnding, judgment, loading, showObjectionBox]);

  useEffect(() => {
    return () => {
      if (cutInTimerRef.current) clearTimeout(cutInTimerRef.current);
      recognitionRef.current?.stop();
    };
  }, []);

  const stopVoiceInput = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // 무시
      }
      recognitionRef.current = null;
    }
    setListeningTarget(null);
  };

  const toggleVoiceInput = (target: "main" | "objection") => {
    if (listeningTarget === target) {
      stopVoiceInput();
      return;
    }

    if (listeningTarget !== null) {
      stopVoiceInput();
    }

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      alert(
        "현재 브라우저에서는 음성 인식을 지원하지 않습니다. Chrome 또는 Edge 브라우저를 이용해 주세요."
      );
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "ko-KR";
    recognition.continuous = true;
    recognition.interimResults = true;

    const currentText = target === "main" ? input : objectionReason;
    baseTextRef.current = currentText.trim();
    const maxLen = target === "main" ? MAX_INPUT_LENGTH : MAX_OBJECTION_LENGTH;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let spoken = "";
      for (let i = 0; i < event.results.length; i++) {
        spoken += event.results[i][0].transcript;
      }
      const prefix = baseTextRef.current ? `${baseTextRef.current} ` : "";
      const combined = `${prefix}${spoken.trim()}`.slice(0, maxLen);

      if (target === "main") {
        setInput(combined);
      } else {
        setObjectionReason(combined);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === "not-allowed") {
        alert(
          "마이크 접근 권한이 차단되어 있습니다. 브라우저 주소창 왼쪽 자물쇠 아이콘에서 마이크를 허용해 주세요."
        );
      }
      setListeningTarget(null);
      recognitionRef.current = null;
    };

    recognition.onend = () => {
      setListeningTarget(null);
      recognitionRef.current = null;
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListeningTarget(target);
    } catch {
      setListeningTarget(null);
    }
  };

  const enterModeLobby = (mode: "1v1_heated" | "judge_mode") => {
    stopVoiceInput();
    setGameMode(mode);
    setStep("lobby");
  };

  const pickRandomTopic = () => {
    setIsRolling(true);
    const candidates = RANDOM_TOPICS.filter((t) => t !== topicInput.trim());
    const pool = candidates.length > 0 ? candidates : RANDOM_TOPICS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setTopicInput(picked);
    setTimeout(() => setIsRolling(false), 250);
  };

  const triggerAiFirstTurn = async (topicData: TopicItem, effectiveUserSide: "찬성" | "반대") => {
    setLoading(true);
    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "debate",
          topic: topicData.title,
          factSheet: topicData.factSheet,
          history: [],
          userSide: effectiveUserSide,
          aiPersona,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`선공 생성 오류: ${data.error}`);
        return;
      }
      setHistory([{ role: "model", parts: [{ text: data.reply }] }]);
      setTimeLeft(180);
    } finally {
      setLoading(false);
    }
  };

  const launchArena = (topicData: TopicItem, sideOverride?: "찬성" | "반대") => {
    stopVoiceInput();
    const effectiveSide = sideOverride ?? userSide;
    if (sideOverride) setUserSide(sideOverride);

    setActiveTopic(topicData);
    setHistory([]);
    setJudgeTimeline([]);
    setObjectionUsed({ 찬성: false, 반대: false });
    setShowObjectionBox(false);
    setObjectionReason("");
    setObjectionCutIn(null);
    setHeatedEnding(null);
    setJudgment(null);
    setInput("");
    setRound(1);
    setTimeLeft(180);
    setCopied(false);
    setShowFactSheet(true);
    setStep("debate");

    if (gameMode === "1v1_heated" && effectiveSide === "반대") {
      triggerAiFirstTurn(topicData, effectiveSide);
    }
  };

  const handleStartFromLobby = async () => {
    const trimmed = topicInput.trim();
    if (!trimmed) {
      alert("논제를 직접 입력하거나 '랜덤 논제 뽑기' 버튼을 눌러주세요.");
      return;
    }

    setGeneratingTopic(true);
    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_factsheet",
          topic: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`논제 생성 오류: ${data.error}`);
        return;
      }

      const topicItem: TopicItem = {
        id: `topic-${Date.now()}`,
        title: data.generated?.normalizedTopic || trimmed,
        factSheet: data.generated?.factSheet || "",
      };

      launchArena(topicItem);
    } finally {
      setGeneratingTopic(false);
    }
  };

  const sendHeatedMessage = async () => {
    if (!input.trim() || loading || round > MAX_ROUNDS) return;
    stopVoiceInput();

    const updatedHistory: Message[] = [
      ...history,
      { role: "user", parts: [{ text: input.trim() }] },
    ];
    setHistory(updatedHistory);
    setInput("");

    if (userSide === "반대" && round >= MAX_ROUNDS) {
      setRound(MAX_ROUNDS + 1);
      setTimeLeft(180);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "debate",
          topic: activeTopic.title,
          factSheet: activeTopic.factSheet,
          history: updatedHistory,
          userSide,
          aiPersona,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`오류 발생: ${data.error}`);
        return;
      }
      setHistory([
        ...updatedHistory,
        { role: "model", parts: [{ text: data.reply }] },
      ]);
      setRound((prev) => prev + 1);
      setTimeLeft(180);
    } finally {
      setLoading(false);
    }
  };

  const requestHeatedEnding = async () => {
    stopVoiceInput();
    setLoading(true);
    try {
      const endingHistory: Message[] = [
        ...history,
        {
          role: "user",
          parts: [
            {
              text: "4라운드 끝났다. 너도 참지 말고 진심으로 열받은 본심 그대로 마지막 한마디 해봐.",
            },
          ],
        },
      ];
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ending",
          topic: activeTopic.title,
          factSheet: activeTopic.factSheet,
          history: endingHistory,
          userSide,
          aiPersona,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`오류 발생: ${data.error}`);
        return;
      }
      setHeatedEnding(data.reply);
    } finally {
      setLoading(false);
    }
  };

  const submitJudgeTurn = () => {
    if (!input.trim() || completedJudgeTurns.length >= judgeTurnOrder.length) return;
    stopVoiceInput();

    const currentSlot = judgeTurnOrder[completedJudgeTurns.length];
    setJudgeTimeline([
      ...judgeTimeline,
      {
        kind: "turn",
        side: currentSlot.side,
        roundLabel: currentSlot.roundLabel,
        text: input.trim(),
      },
    ]);
    setInput("");
    setShowObjectionBox(false);
    setObjectionReason("");
    setTimeLeft(180);
  };

  const submitObjection = async () => {
    if (!currentJudgeSlot || loading) return;
    const bySide = currentJudgeSlot.side;
    if (objectionUsed[bySide]) return;

    const lastTurn = [...completedJudgeTurns].reverse()[0];
    if (!lastTurn) return;

    stopVoiceInput();
    playObjectionSlamSound();
    setObjectionCutIn({ bySide, targetSide: lastTurn.side });
    if (cutInTimerRef.current) clearTimeout(cutInTimerRef.current);
    cutInTimerRef.current = setTimeout(() => {
      setObjectionCutIn(null);
    }, 1450);

    const trimmedReason = objectionReason.trim();
    setLoading(true);
    setShowObjectionBox(false);

    try {
      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "objection",
          topic: activeTopic.title,
          targetSide: lastTurn.side,
          targetStatement: lastTurn.text,
          objectionBy: bySide,
          objectionReason: trimmedReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`이의 제기 판정 오류: ${data.error}`);
        return;
      }

      setObjectionUsed((prev) => ({ ...prev, [bySide]: true }));
      setJudgeTimeline((prev) => [
        ...prev,
        {
          kind: "objection",
          bySide,
          targetSide: lastTurn.side,
          reason: trimmedReason || "방금 발언의 논리적 타당성과 사실관계 검증 요청",
          accepted: Boolean(data.objectionResult?.accepted),
          rulingTitle: data.objectionResult?.rulingTitle || "이의 제기 판정 완료",
          judgeComment: data.objectionResult?.judgeComment || "",
        },
      ]);
      setObjectionReason("");
    } finally {
      setLoading(false);
    }
  };

  const requestJudgment = async () => {
    stopVoiceInput();
    setLoading(true);
    setShowObjectionBox(false);
    try {
      const transcript = judgeTimeline
        .map((item) => {
          if (item.kind === "turn") {
            return `[${item.roundLabel} - ${item.side} 측]: ${item.text}`;
          }
          return `[🚨 ${item.bySide} 측 이의 제기 → AI 판사 ${
            item.accepted ? "이의 인용" : "이의 기각"
          }]: ${item.rulingTitle} - ${item.judgeComment}`;
        })
        .join("\n\n");

      const res = await fetch("/api/debate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "judge",
          topic: activeTopic.title,
          transcript,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(`판결 생성 오류: ${data.error}`);
        return;
      }
      if (data.judgment) {
        setJudgment(data.judgment);
      }
    } finally {
      setLoading(false);
    }
  };

  const copyResultText = () => {
    const personaLabel = aiPersona === "jihoon" ? "강지훈(열혈)" : "서은하(냉철)";
    if (gameMode === "1v1_heated" && heatedEnding) {
      const text = [
        `🔥 [과몰입 AI 맞짱 토론 결과]`,
        `주제: ${activeTopic.title} (나: ${userSide} 측 vs AI: ${personaLabel} ${aiSide} 측)`,
        ``,
        heatedEnding,
      ].join("\n");
      navigator.clipboard.writeText(text);
    } else if (gameMode === "judge_mode" && judgment) {
      const text = [
        `⚖️ [AI 판사 최종 판결문 (${completedJudgeTurns.length}회 공방)]`,
        `주제: ${activeTopic.title}`,
        `🏆 승자: [${judgment.winner} 측 승] (찬성 ${judgment.proScore}점 vs 반대 ${judgment.conScore}점)`,
        `판결 요지: ${judgment.verdictTitle}`,
        ``,
        `- 찬성 측 평: ${judgment.proAnalysis}`,
        `- 반대 측 평: ${judgment.conAnalysis}`,
        `- 최종 선고: ${judgment.finalRuling}`,
      ].join("\n");
      navigator.clipboard.writeText(text);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const formatTime = (sec: number) => {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  // ==========================================
  // 0단계: 메인 인트로 바탕화면 (모드 선택 런처)
  // ==========================================
  if (step === "intro") {
    return (
      <main className="relative min-h-dvh bg-slate-950 text-slate-100 flex flex-col justify-between overflow-hidden px-4 py-8">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-rose-600/15 blur-3xl" />
          <div className="absolute top-1/3 -right-32 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 w-96 h-96 rounded-full bg-indigo-600/15 blur-3xl" />
        </div>

        <header className="relative z-10 max-w-4xl w-full mx-auto flex items-center justify-between border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-mono tracking-wider text-slate-400">
              DEBATE ARENA OS · ONLINE
            </span>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-slate-900/90 border border-slate-800 font-semibold text-indigo-300">
            50종 랜덤 논제 · 최대 1,000자 변론
          </span>
        </header>

        <section className="relative z-10 max-w-4xl w-full mx-auto my-auto py-8 space-y-8">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-semibold tracking-wide">
              술자리 · 단톡방 끝장 설전 플랫폼
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
              오늘 밤, 누구와 붙어볼까?
            </h1>
            <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto">
              진심으로 열받은 AI와 1:1 맞짱을 뜨거나, 친구와 찬반으로 나뉘어 마이크 음성 변론과 함께 AI 판사에게 냉철한 판결을 받아보세요.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <button
              type="button"
              onClick={() => enterModeLobby("1v1_heated")}
              className="group relative text-left p-7 rounded-3xl bg-gradient-to-b from-slate-900/95 to-rose-950/20 border border-slate-800 hover:border-rose-500/80 transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl hover:shadow-rose-950/40 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-2xl animate-pulse">
                    🔥
                  </span>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30">
                    1 : 1 설전 모드
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold text-white group-hover:text-rose-300 transition">
                    AI 토론
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    절대 논리를 굽히지 않는 빡친 AI와 4라운드 동안 핏대 세우며 1:1로 맞붙습니다. 찬성·반대 진영에 따라 선공이 자동 결정됩니다.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #페르소나_선택 (강지훈 vs 서은하)
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #찬반_선공자동화
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #1000자_음성변론
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-rose-400 group-hover:text-rose-300">
                <span>AI와 맞짱 뜨러 가기</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => enterModeLobby("judge_mode")}
              className="group relative text-left p-7 rounded-3xl bg-gradient-to-b from-slate-900/95 to-amber-950/20 border border-slate-800 hover:border-amber-500/80 transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl hover:shadow-amber-950/40 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-2xl">
                    ⚖️
                  </span>
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    2인 찬반 · 심판 모드
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold text-white group-hover:text-amber-300 transition">
                    AI 판사
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    친구와 찬성·반대로 나뉘어 최대 1,000자의 논리 또는 마이크 음성으로 변론하고, 결정적 순간엔 &apos;이의 제기&apos; 컷인으로 허점을 찌르세요.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #이의있음_컷인연출
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #설득력_점수게이지
                  </span>
                  <span className="text-[11px] px-2.5 py-0.5 rounded bg-slate-950/80 border border-slate-800 text-slate-400">
                    #말로_변론하기
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-sm font-bold text-amber-400 group-hover:text-amber-300">
                <span>AI 판사 법정 입장하기</span>
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </div>
            </button>
          </div>
        </section>

        <footer className="relative z-10 max-w-4xl w-full mx-auto text-center text-xs text-slate-500 pt-4 border-t border-slate-900">
          원하는 모드를 선택하면 다음 화면에서 직접 논제를 입력하거나 50가지 랜덤 주제를 뽑을 수 있습니다.
        </footer>
      </main>
    );
  }

  // ==========================================
  // 1단계: 논제 및 세부 옵션 설정 로비
  // ==========================================
  if (step === "lobby") {
    return (
      <main className="min-h-dvh bg-slate-950 text-slate-100 px-4 py-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <header className="space-y-3 border-b border-slate-800 pb-6">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep("intro")}
                className="text-xs text-slate-400 hover:text-white transition"
              >
                ← 메인 바탕화면으로
              </button>

              <span
                className={`text-xs font-bold px-3 py-1 rounded-full border ${
                  gameMode === "1v1_heated"
                    ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                }`}
              >
                {gameMode === "1v1_heated"
                  ? "🔥 AI 토론 (1:1 맞짱)"
                  : "⚖️ AI 판사 (2인 찬반 심판)"}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {gameMode === "1v1_heated"
                ? "토론할 AI 상대와 논제를 정하세요"
                : "판결받을 논제와 발언 횟수를 정하세요"}
            </h1>
            <p className="text-sm text-slate-400">
              {gameMode === "1v1_heated"
                ? "찬성을 고르면 내가 선공하고, 반대를 고르면 찬성 측 AI가 먼저 선제공격을 날립니다."
                : "각 진영마다 경기당 1회씩 '이의 제기' 찬스를 사용해 상대 발언을 즉석 검증할 수 있습니다."}
            </p>
          </header>

          {gameMode === "1v1_heated" && (
            <section className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <span className="text-base text-rose-400">👤</span>
                <h3 className="text-sm font-bold text-white">
                  1:1 맞짱 AI 토론 상대 선택 (성격 / 화법)
                </h3>
              </div>

              <div className="w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-950 aspect-[16/9] md:aspect-[2/1] relative">
                <img
                  src="/opponents.png"
                  alt="AI Opponents Selection Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    const parent = e.currentTarget.parentElement;
                    if (parent && !parent.querySelector(".img-fallback")) {
                      const div = document.createElement("div");
                      div.className =
                        "img-fallback absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs text-rose-300";
                      div.innerHTML =
                        "<p class='font-bold mb-1'>⚠ [opponents.png] 이미지를 찾을 수 없습니다.</p><p class='text-slate-500'>C:\\dev\\debate-mvp\\public\\opponents.png 경로에 저장해 주세요.</p>";
                      parent.appendChild(div);
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => setAiPersona("jihoon")}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    aiPersona === "jihoon"
                      ? "bg-rose-950/25 border-rose-500 ring-2 ring-rose-500/50 shadow-md"
                      : "bg-slate-950 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      🔥 강지훈 (열혈 & 과몰입)
                    </span>
                    {aiPersona === "jihoon" && (
                      <span className="text-xs text-rose-400 font-bold">선택됨</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong>스타일:</strong> 혈기왕성하게 흥분하며 기세를 누르는 스타일
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 italic">
                    &quot;아니 진짜 말이 안 통하네? 말도 안 되는 고집 좀 그만 부려!&quot;
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setAiPersona("eunha")}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    aiPersona === "eunha"
                      ? "bg-cyan-950/25 border-cyan-500 ring-2 ring-cyan-500/50 shadow-md"
                      : "bg-slate-950 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                      ❄️ 서은하 (냉철 & 분석)
                    </span>
                    {aiPersona === "eunha" && (
                      <span className="text-xs text-cyan-400 font-bold">선택됨</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong>스타일:</strong> 낮고 차가우며 비꼬듯이 모순을 분석해 뼈 때리는 스타일
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1 italic">
                    &quot;그건 네 사소한 감정적인 착각일 뿐이야. 팩트로 조목조목 짚어줄게.&quot;
                  </p>
                </button>
              </div>
            </section>
          )}

          {gameMode === "judge_mode" && (
            <section className="p-5 rounded-2xl bg-slate-900/90 border border-amber-500/25 space-y-3.5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-base text-amber-400">⚖️</span>
                  <h3 className="text-sm font-bold text-white">
                    담당 재판관 · AI 판사 법정
                  </h3>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                  진영별 이의 제기 1회 · 1,000자 음성 변론
                </span>
              </div>

              <div className="w-full rounded-xl overflow-hidden border border-amber-500/30 bg-slate-950 aspect-[16/9] md:aspect-[21/9] relative">
                <img
                  src="/judge.png"
                  alt="AI Judge Presiding Preview"
                  className="w-full h-full object-cover object-center"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    const parent = e.currentTarget.parentElement;
                    if (parent && !parent.querySelector(".img-fallback")) {
                      const div = document.createElement("div");
                      div.className =
                        "img-fallback absolute inset-0 flex flex-col items-center justify-center p-4 text-center text-xs text-amber-300";
                      div.innerHTML =
                        "<p class='font-bold mb-1'>⚠ [judge.png] 이미지를 찾을 수 없습니다.</p><p class='text-slate-500'>C:\\dev\\debate-mvp\\public\\judge.png 경로에 저장해 주세요.</p>";
                      parent.appendChild(div);
                    }
                  }}
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent p-3.5 flex items-end justify-between">
                  <p className="text-xs text-amber-200/90 font-medium">
                    &quot;양측의 논리 허점과 근거의 타당성을 냉정하게 대조하여 점수와 승자를 선고하겠습니다.&quot;
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="p-6 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <span>💬</span>오늘의 토론 논제
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  직접 주제를 적거나 50가지 랜덤 뽑기로 술자리 논쟁 거리를 정하세요.
                </p>
              </div>

              <button
                type="button"
                onClick={pickRandomTopic}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs sm:text-sm font-bold shadow-md shadow-indigo-950/60 transition active:scale-95 shrink-0 ${
                  isRolling ? "ring-2 ring-indigo-300" : ""
                }`}
              >
                <span className={isRolling ? "animate-spin" : ""}>🎲</span>
                <span>랜덤 논제 뽑기 (50종)</span>
              </button>
            </div>

            <div className="relative">
              <textarea
                rows={2}
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleStartFromLobby();
                  }
                }}
                placeholder="토론할 주제를 입력하거나 우측 상단 '🎲 랜덤 논제 뽑기'를 눌러보세요!"
                maxLength={200}
                className={`w-full bg-slate-950 border rounded-xl px-4 py-3.5 text-sm sm:text-base text-white placeholder-slate-500 resize-none focus:outline-none transition ${
                  isRolling
                    ? "border-indigo-400 ring-2 ring-indigo-500/30"
                    : "border-slate-700 focus:border-indigo-500"
                }`}
              />
              {topicInput && (
                <button
                  type="button"
                  onClick={() => setTopicInput("")}
                  className="absolute right-3 bottom-3 text-[11px] text-slate-500 hover:text-slate-300"
                >
                  지우기
                </button>
              )}
            </div>
          </section>

          <section className="p-5 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            {gameMode === "1v1_heated" ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">나의 진영 선택</span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      userSide === "찬성"
                        ? "bg-cyan-500/15 text-cyan-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {userSide === "찬성"
                      ? "⚡ 내가 먼저 선공"
                      : `🔥 ${aiPersona === "jihoon" ? "강지훈" : "서은하"}이 먼저 선공`}
                  </span>
                </div>
                <div className="flex gap-2">
                  {(["찬성", "반대"] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => setUserSide(side)}
                      className={`px-4 py-2 rounded-lg text-sm font-semibold border transition ${
                        userSide === side
                          ? side === "찬성"
                            ? "bg-cyan-500/20 border-cyan-400 text-cyan-300"
                            : "bg-rose-500/20 border-rose-400 text-rose-300"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {side} 측 ({side === "찬성" ? "선공" : "후공"})
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">
                  총 발언 횟수 선택 (찬성·반대 교대)
                </div>
                <div className="flex flex-wrap gap-2">
                  {JUDGE_TURN_OPTIONS.map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setJudgeMaxTurns(count)}
                      className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition ${
                        judgeMaxTurns === count
                          ? "bg-amber-500/20 border-amber-400 text-amber-300"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {count}회{" "}
                      <span className="text-xs opacity-75">
                        (각 {count / 2}번)
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleStartFromLobby}
              disabled={generatingTopic}
              className={`px-6 py-3.5 rounded-lg text-white font-semibold text-sm transition shadow-md shrink-0 ${
                gameMode === "1v1_heated"
                  ? "bg-rose-600 hover:bg-rose-500 shadow-rose-950"
                  : "bg-amber-600 hover:bg-amber-500 shadow-amber-950"
              } disabled:opacity-50`}
            >
              {generatingTopic
                ? "AI가 쟁점 정리 중..."
                : gameMode === "1v1_heated"
                ? `[${aiPersona === "jihoon" ? "강지훈" : "서은하"} 측]과 1:1 맞짱 시작 →`
                : `법정 입장 · ${judgeMaxTurns}회 토론 시작 →`}
            </button>
          </section>
        </div>
      </main>
    );
  }

  // ==========================================
  // 2단계: 실제 토론 / 판사 진행 화면
  // ==========================================
  const currentJudgeSlot =
    gameMode === "judge_mode" && completedJudgeTurns.length < judgeTurnOrder.length
      ? judgeTurnOrder[completedJudgeTurns.length]
      : null;

  const canUseObjection =
    gameMode === "judge_mode" &&
    currentJudgeSlot !== null &&
    completedJudgeTurns.length > 0 &&
    !objectionUsed[currentJudgeSlot.side] &&
    !loading;

  const totalVerdictScore = judgment
    ? Math.max(1, judgment.proScore + judgment.conScore)
    : 100;
  const proRatio = judgment
    ? Math.round((judgment.proScore / totalVerdictScore) * 100)
    : 50;
  const conRatio = 100 - proRatio;
  const scoreDiff = judgment ? Math.abs(judgment.proScore - judgment.conScore) : 0;
  const verdictBadgeLabel =
    scoreDiff <= 4
      ? "🔥 초접전 신승"
      : scoreDiff >= 15
      ? "💥 압도적 완승"
      : "⚖️ 판정승";

  return (
    <main className="relative h-dvh bg-slate-950 text-slate-100 flex flex-col overflow-hidden">
      <style>{`
        @keyframes objectionSlam {
          0% {
            opacity: 0;
            transform: scale(1.45) rotate(-2deg);
          }
          12% {
            opacity: 1;
            transform: scale(0.98) rotate(1deg);
          }
          20% {
            transform: scale(1.02) translateX(-8px);
          }
          28% {
            transform: scale(1) translateX(8px);
          }
          36% {
            transform: scale(1) translateX(-4px);
          }
          44% {
            transform: scale(1) translateX(0);
          }
          82% {
            opacity: 1;
            transform: scale(1);
          }
          100% {
            opacity: 0;
            transform: scale(1.05);
          }
        }
        @keyframes objectionFlash {
          0% { opacity: 0.9; }
          25% { opacity: 0.15; }
          100% { opacity: 0; }
        }
        .animate-objection-slam {
          animation: objectionSlam 1.45s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-objection-flash {
          animation: objectionFlash 0.55s ease-out forwards;
        }
      `}</style>

      {/* 🚨 이의 제기(OBJECTION!) 풀스크린 컷인 오버레이 */}
      {objectionCutIn && (
        <div
          onClick={() => setObjectionCutIn(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm px-4 cursor-pointer select-none"
        >
          <div className="pointer-events-none absolute inset-0 bg-amber-300 animate-objection-flash" />

          <div className="animate-objection-slam relative w-full max-w-3xl rounded-3xl overflow-hidden border-4 border-amber-400 shadow-[0_0_80px_rgba(245,158,11,0.75)] bg-slate-950">
            <div className="relative aspect-[16/9] w-full bg-gradient-to-r from-rose-950 via-amber-950 to-slate-950">
              <img
                src="/objection.png"
                alt="이의 있음 컷인"
                className={`w-full h-full object-cover ${
                  objectionCutIn.bySide === "반대" ? "scale-x-[-1]" : ""
                }`}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/40" />

              <div
                className={`absolute top-4 ${
                  objectionCutIn.bySide === "찬성" ? "left-4" : "right-4"
                }`}
              >
                <span
                  className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-black shadow-lg border ${
                    objectionCutIn.bySide === "찬성"
                      ? "bg-cyan-500 text-slate-950 border-cyan-200"
                      : "bg-rose-600 text-white border-rose-300"
                  }`}
                >
                  🚨 {objectionCutIn.bySide} 측 긴급 이의 제기!
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-5 flex flex-col items-center text-center px-4">
                <div className="px-6 py-2 rounded-2xl bg-gradient-to-r from-red-600 via-amber-500 to-red-600 border-2 border-white shadow-2xl transform -skew-x-6">
                  <span className="block text-2xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_3px_6px_rgba(0,0,0,0.9)]">
                    이의 있음!! (OBJECTION!)
                  </span>
                </div>
                <span className="mt-2 text-xs sm:text-sm font-bold text-amber-200 drop-shadow">
                  [{objectionCutIn.targetSide} 측] 발언에 대한 AI 판사 즉석 검증 요청
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col px-4 py-3 overflow-hidden">
        <header className="border-b border-slate-800 pb-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  stopVoiceInput();
                  setStep("lobby");
                }}
                className="text-xs text-slate-400 hover:text-white transition"
              >
                ← 논제 다시 고르기
              </button>
              <span className="text-slate-700">|</span>
              <button
                type="button"
                onClick={() => {
                  stopVoiceInput();
                  setStep("intro");
                }}
                className="text-xs text-slate-500 hover:text-slate-300 transition"
              >
                메인 화면
              </button>
            </div>

            <div className="flex items-center gap-2">
              {!isDebateFinished && (
                <span
                  className={`text-xs font-mono px-2.5 py-0.5 rounded border ${
                    timeLeft <= 30
                      ? "bg-rose-950/60 border-rose-500/50 text-rose-300"
                      : "bg-slate-900 border-slate-700 text-slate-300"
                  }`}
                >
                  ⏱ {formatTime(timeLeft)}
                </span>
              )}
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded border ${
                  gameMode === "1v1_heated"
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/30"
                    : "bg-amber-500/20 text-amber-300 border-amber-500/30"
                }`}
              >
                {gameMode === "1v1_heated"
                  ? round <= MAX_ROUNDS
                    ? `${round} / ${MAX_ROUNDS} 라운드`
                    : "4라운드 종료"
                  : completedJudgeTurns.length < judgeTurnOrder.length
                  ? `${completedJudgeTurns.length + 1} / ${judgeTurnOrder.length} 번째 발언`
                  : `변론 종료 (${judgeTurnOrder.length}회)`}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <h1 className="font-bold text-sm sm:text-base text-white truncate">
              {activeTopic.title}
            </h1>
            <button
              type="button"
              onClick={() => setShowFactSheet((prev) => !prev)}
              className="text-xs px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 shrink-0"
            >
              {showFactSheet ? "쟁점 힌트 접기" : "쟁점 힌트 보기"}
            </button>
          </div>

          {gameMode === "1v1_heated" ? (
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="px-2 py-1 rounded text-[11px] bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
                {aiPersona === "jihoon" ? "🔥 과몰입 AI 강지훈 · " : "❄️ 냉철 AI 서은하 · "}
                {aiSide} 측 ({aiSide === "찬성" ? "선공" : "후공"})
              </span>
              <span className="px-2 py-1 rounded text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                나 · {userSide} 측 ({userSide === "찬성" ? "선공" : "후공"})
              </span>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs pt-0.5">
              <span className="px-2 py-0.5 rounded text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold">
                찬성 측 {objectionUsed.찬성 ? "(이의사용됨)" : "(이의1회)"}
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] bg-amber-500/15 text-amber-300 border border-amber-500/30">
                ⚖️ AI 판사 (총 {judgeMaxTurns}회)
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
                반대 측 {objectionUsed.반대 ? "(이의사용됨)" : "(이의1회)"}
              </span>
            </div>
          )}
        </header>

        {showFactSheet && (
          <div className="mt-3 p-3.5 rounded-lg bg-slate-900/90 border border-slate-800 text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
            {activeTopic.factSheet}
          </div>
        )}

        {/* 대화 및 변론 영역 */}
        <div className="flex-1 overflow-y-auto space-y-4 py-4 pr-1">
          {gameMode === "1v1_heated" ? (
            <>
              {history.length === 0 && !loading && (
                <div className="text-center py-10 text-xs text-slate-500 flex flex-col items-center gap-2">
                  <span>[{userSide} 측 · 선공] 입장에서 첫 번째 주장을 시작해 보세요.</span>
                  <span>
                    {aiPersona === "jihoon"
                      ? "강지훈(열혈)이 핏대 세우며 가파르게 달려들 겁니다."
                      : "서은하(냉철)가 차갑고 날카로운 반박을 준비 중입니다."}
                  </span>
                </div>
              )}

              {history.map((msg, idx) =>
                msg.role === "user" ? (
                  <div key={idx} className="flex flex-col items-end animate-fade-in">
                    <span className="text-[11px] text-cyan-400 mb-1">
                      나 · {userSide} 측
                    </span>
                    <div className="max-w-[82%] p-3.5 rounded-2xl rounded-tr-sm bg-indigo-600 text-white text-sm whitespace-pre-wrap leading-relaxed shadow-lg">
                      {msg.parts[0].text}
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="flex flex-col items-start animate-fade-in">
                    <span className="text-[11px] text-rose-400 mb-1 font-bold">
                      {aiPersona === "jihoon" ? "🔥 AI 강지훈 · " : "❄️ AI 서은하 · "}
                      {aiSide} 측 {idx === 0 && userSide === "반대" ? "(선공)" : ""}
                    </span>
                    <div
                      className={`max-w-[85%] p-3.5 rounded-2xl rounded-tl-sm text-slate-100 text-sm whitespace-pre-wrap leading-relaxed border ${
                        aiPersona === "jihoon"
                          ? "bg-rose-950/20 border-rose-500/30"
                          : "bg-slate-900 border-cyan-800/60"
                      }`}
                    >
                      {msg.parts[0].text}
                    </div>
                  </div>
                )
              )}

              {heatedEnding && (
                <div
                  className={`mt-6 p-5 rounded-2xl bg-gradient-to-br border space-y-3 shadow-2xl ${
                    aiPersona === "jihoon"
                      ? "from-rose-950/40 via-slate-900 to-slate-950 border-rose-500/50"
                      : "from-cyan-950/30 via-slate-900 to-slate-950 border-cyan-500/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-black ${
                        aiPersona === "jihoon" ? "text-rose-300" : "text-cyan-300"
                      }`}
                    >
                      {aiPersona === "jihoon"
                        ? "🔥 토론 종료 · 열받은 강지훈의 최후 통첩"
                        : "❄️ 토론 종료 · 서은하의 싸늘한 최후 판결"}
                    </span>
                    <button
                      type="button"
                      onClick={copyResultText}
                      className="text-xs px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                    >
                      {copied ? "✓ 복사 완료!" : "대화 결과 복사"}
                    </button>
                  </div>
                  <p className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed">
                    {heatedEnding}
                  </p>
                </div>
              )}
            </>
          ) : (
            <>
              {judgeTimeline.length === 0 && (
                <div className="text-center py-10 text-xs text-slate-500">
                  먼저 <strong className="text-cyan-400">[찬성 측]</strong>부터 1라운드 주장을 입력하거나 음성으로 변론하세요!
                </div>
              )}

              {judgeTimeline.map((item, idx) => {
                if (item.kind === "objection") {
                  return (
                    <div
                      key={idx}
                      className={`mx-auto max-w-[92%] p-4 rounded-2xl border shadow-lg space-y-2 ${
                        item.accepted
                          ? "bg-amber-950/35 border-amber-400/60"
                          : "bg-slate-900/95 border-slate-700"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-amber-300">
                          🚨 [{item.bySide} 측] 이의 제기! → {item.targetSide} 측 발언 검증
                        </span>
                        <span
                          className={`text-[11px] font-black px-2.5 py-0.5 rounded-full ${
                            item.accepted
                              ? "bg-amber-400 text-slate-950"
                              : "bg-slate-800 text-slate-300 border border-slate-600"
                          }`}
                        >
                          {item.accepted ? "⚖️ 이의 인용!" : "⚖️ 이의 기각"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 italic">
                        &quot;{item.reason}&quot;
                      </p>
                      <div className="pt-1 border-t border-slate-800/80 space-y-1">
                        <div className="text-xs font-bold text-white">
                          {item.rulingTitle}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                          {item.judgeComment}
                        </p>
                      </div>
                    </div>
                  );
                }

                return item.side === "찬성" ? (
                  <div key={idx} className="flex flex-col items-start animate-fade-in">
                    <span className="text-[11px] text-cyan-400 mb-1 font-semibold">
                      찬성 측 · {item.roundLabel}
                    </span>
                    <div className="max-w-[84%] p-3.5 rounded-2xl rounded-tl-sm bg-cyan-950/30 border border-cyan-500/40 text-slate-100 text-sm whitespace-pre-wrap leading-relaxed">
                      {item.text}
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="flex flex-col items-end animate-fade-in">
                    <span className="text-[11px] text-rose-400 mb-1 font-semibold">
                      반대 측 · {item.roundLabel}
                    </span>
                    <div className="max-w-[84%] p-3.5 rounded-2xl rounded-tr-sm bg-rose-950/30 border border-rose-500/40 text-slate-100 text-sm whitespace-pre-wrap leading-relaxed">
                      {item.text}
                    </div>
                  </div>
                );
              })}

              {judgment && (
                <div className="mt-6 rounded-2xl overflow-hidden bg-gradient-to-br from-amber-950/40 via-slate-900 to-slate-950 border border-amber-500/50 shadow-xl">
                  <div className="w-full h-36 sm:h-44 relative bg-slate-950 border-b border-amber-500/30">
                    <img
                      src="/judge.png"
                      alt="AI Judge Verdict Banner"
                      className="w-full h-full object-cover object-center"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
                    <div className="absolute bottom-3 left-5 right-5 flex items-center justify-between">
                      <span className="text-xs font-bold tracking-wider text-amber-300 bg-slate-950/80 px-2.5 py-1 rounded border border-amber-500/40">
                        ⚖️ AI 판사 최종 선고
                      </span>
                      <button
                        type="button"
                        onClick={copyResultText}
                        className="text-xs px-2.5 py-1.5 rounded bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 shrink-0 transition font-medium"
                      >
                        {copied ? "✓ 복사 완료!" : "판결문 복사"}
                      </button>
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    <div className="border-b border-slate-800 pb-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-3 py-1 rounded-lg text-sm font-black ${
                            judgment.winner === "찬성"
                              ? "bg-cyan-500 text-slate-950"
                              : "bg-rose-500 text-white"
                          }`}
                        >
                          🏆 {judgment.winner} 측 승
                        </span>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {verdictBadgeLabel} (+{scoreDiff}점 차)
                        </span>
                      </div>
                      <p className="text-sm sm:text-base font-bold text-white">
                        {judgment.verdictTitle}
                      </p>
                    </div>

                    {/* 설득력 점수 게이지 시각화 바 */}
                    <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <div className="flex items-center gap-1.5 text-cyan-400">
                          <span>찬성 측</span>
                          <span className="text-base font-black text-cyan-300">
                            {judgment.proScore}점
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          설득력 점수 게이지
                        </span>
                        <div className="flex items-center gap-1.5 text-rose-400">
                          <span className="text-base font-black text-rose-300">
                            {judgment.conScore}점
                          </span>
                          <span>반대 측</span>
                        </div>
                      </div>

                      <div className="w-full h-4 rounded-full bg-slate-900 p-0.5 border border-slate-700/80 flex overflow-hidden">
                        <div
                          style={{ width: `${proRatio}%` }}
                          className="h-full bg-gradient-to-r from-cyan-600 to-cyan-400 rounded-l-full transition-all duration-700"
                        />
                        <div className="w-0.5 h-full bg-white/80 shrink-0" />
                        <div
                          style={{ width: `${conRatio}%` }}
                          className="h-full bg-gradient-to-l from-rose-600 to-rose-400 rounded-r-full transition-all duration-700"
                        />
                      </div>

                      <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                        <span>논리 점유율 {proRatio}%</span>
                        <span>논리 점유율 {conRatio}%</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-slate-950/80 border border-cyan-500/25 space-y-1">
                        <div className="font-bold text-cyan-400">찬성 측 변론 평가</div>
                        <p className="text-slate-300 leading-relaxed">
                          {judgment.proAnalysis}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-950/80 border border-rose-500/25 space-y-1">
                        <div className="font-bold text-rose-400">반대 측 변론 평가</div>
                        <p className="text-slate-300 leading-relaxed">
                          {judgment.conAnalysis}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                      <div className="text-xs font-bold text-amber-300">최종 선고 사유</div>
                      <p className="text-sm text-slate-100 leading-relaxed">
                        {judgment.finalRuling}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-rose-400 animate-pulse">
              <span>●</span>
              <span>
                {gameMode === "judge_mode"
                  ? "AI 판사가 법정 기록을 검토하고 있습니다..."
                  : history.length === 0 && userSide === "반대"
                  ? "찬성 측 AI가 선제공격 주장을 준비 중입니다..."
                  : round > MAX_ROUNDS
                  ? "AI가 열받아서 마지막 할 말을 고르는 중입니다..."
                  : "AI가 어이없어하며 반박을 준비 중입니다..."}
              </span>
            </div>
          )}

          <div ref={chatBottomRef} />
        </div>

        {/* 하단 입력 및 액션 바 */}
        <footer className="pt-3 border-t border-slate-800">
          {gameMode === "1v1_heated" ? (
            round <= MAX_ROUNDS ? (
              <div className="space-y-1.5">
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => toggleVoiceInput("main")}
                    disabled={loading}
                    title="마이크 음성으로 주장 입력"
                    className={`px-3 py-3 rounded-lg text-xs font-bold border transition shrink-0 flex items-center gap-1 ${
                      listeningTarget === "main"
                        ? "bg-red-600 border-red-400 text-white animate-pulse"
                        : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200"
                    } disabled:opacity-40`}
                  >
                    <span>{listeningTarget === "main" ? "⏹" : "🎤"}</span>
                    <span>{listeningTarget === "main" ? "중지" : "음성"}</span>
                  </button>

                  <textarea
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendHeatedMessage();
                      }
                    }}
                    disabled={loading}
                    placeholder={
                      listeningTarget === "main"
                        ? "🎙️ 듣고 있습니다... 말씀하시면 자동으로 입력됩니다"
                        : loading && history.length === 0
                        ? "AI가 먼저 선공을 날리는 중입니다..."
                        : `${userSide} 측 주장을 자유롭게 입력하세요 (최대 ${MAX_INPUT_LENGTH.toLocaleString()}자 · 줄바꿈 Shift+Enter)`
                    }
                    maxLength={MAX_INPUT_LENGTH}
                    className={`flex-1 bg-slate-900 border focus:outline-none rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 resize-none leading-relaxed disabled:opacity-50 ${
                      listeningTarget === "main"
                        ? "border-red-500 ring-1 ring-red-500/40"
                        : "border-slate-700 focus:border-rose-500/50"
                    }`}
                  />

                  <button
                    type="button"
                    onClick={sendHeatedMessage}
                    disabled={loading || !input.trim()}
                    className="bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white px-5 py-3 rounded-lg text-sm font-semibold transition shrink-0"
                  >
                    전송
                  </button>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 px-1">
                  <span>
                    {listeningTarget === "main"
                      ? "🔴 마이크 녹음 중 — 말을 마친 뒤 [중지] 또는 [전송]을 누르세요."
                      : `${aiPersona === "jihoon" ? "과몰입 강지훈" : "냉철 서은하"}과 격렬히 맞붙고 있습니다.`}
                  </span>
                  <span
                    className={
                      input.length >= MAX_INPUT_LENGTH - 50 ? "text-amber-400 font-semibold" : ""
                    }
                  >
                    {input.length.toLocaleString()} / {MAX_INPUT_LENGTH.toLocaleString()}자
                  </span>
                </div>
              </div>
            ) : !heatedEnding ? (
              <button
                type="button"
                onClick={requestHeatedEnding}
                disabled={loading}
                className="w-full bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-500 hover:to-orange-500 disabled:opacity-50 text-white py-3.5 rounded-lg text-sm font-bold transition shadow-lg"
              >
                {loading
                  ? "빡친 AI의 최후 통첩 불러오는 중..."
                  : "토론 종료! 열받은 AI의 마지막 본심 듣기"}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => launchArena(activeTopic, aiSide)}
                  className="flex-1 py-3 px-4 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition"
                >
                  [{aiSide} 측]으로 진영 바꿔 다시 싸우기
                </button>
                <button
                  type="button"
                  onClick={() => setStep("lobby")}
                  className="py-3 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium transition"
                >
                  다른 주제 고르기
                </button>
              </div>
            )
          ) : currentJudgeSlot ? (
            <div className="space-y-2">
              {showObjectionBox && canUseObjection && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/60 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-amber-300">
                      🚨 [{currentJudgeSlot.side} 측] 이의 제기 (발언권 소모 없음 · 최대 {MAX_OBJECTION_LENGTH}자)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (listeningTarget === "objection") stopVoiceInput();
                        setShowObjectionBox(false);
                      }}
                      className="text-slate-400 hover:text-white"
                    >
                      닫기 ✕
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => toggleVoiceInput("objection")}
                      disabled={loading}
                      title="마이크 음성으로 이의 사유 입력"
                      className={`px-2.5 py-2 rounded-lg text-xs font-bold border transition shrink-0 ${
                        listeningTarget === "objection"
                          ? "bg-red-600 border-red-400 text-white animate-pulse"
                          : "bg-slate-900 hover:bg-slate-800 border-amber-500/40 text-amber-200"
                      }`}
                    >
                      {listeningTarget === "objection" ? "⏹" : "🎤"}
                    </button>
                    <input
                      type="text"
                      value={objectionReason}
                      onChange={(e) => setObjectionReason(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && submitObjection()}
                      placeholder={
                        listeningTarget === "objection"
                          ? "🎙️ 이의 제기 사유를 말씀하세요..."
                          : "어느 부분이 억지인지 지적 (비워두면 판사 직권 검증)"
                      }
                      maxLength={MAX_OBJECTION_LENGTH}
                      className="flex-1 bg-slate-950 border border-amber-500/40 focus:border-amber-400 focus:outline-none rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500"
                    />
                    <button
                      type="button"
                      onClick={submitObjection}
                      disabled={loading}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition shrink-0"
                    >
                      이의 신청!
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs px-1 gap-2">
                <span
                  className={`font-bold ${
                    currentJudgeSlot.side === "찬성"
                      ? "text-cyan-400"
                      : "text-rose-400"
                  }`}
                >
                  ▶ 현재 입력 차례: [{currentJudgeSlot.side} 측] ({currentJudgeSlot.roundLabel})
                </span>

                <div className="flex items-center gap-2.5 shrink-0">
                  {canUseObjection && !showObjectionBox && (
                    <button
                      type="button"
                      onClick={() => setShowObjectionBox(true)}
                      className="px-2.5 py-1 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-300 text-[11px] font-extrabold transition"
                    >
                      🚨 이의 제기! (1회)
                    </button>
                  )}

                  {completedJudgeTurns.length >= 2 &&
                    completedJudgeTurns.length % 2 === 0 && (
                      <button
                        type="button"
                        onClick={requestJudgment}
                        disabled={loading}
                        className="text-amber-400 hover:text-amber-300 underline font-semibold"
                      >
                        바로 판결 받기 →
                      </button>
                    )}
                </div>
              </div>

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={() => toggleVoiceInput("main")}
                  disabled={loading}
                  title="마이크 음성으로 변론 입력"
                  className={`px-3 py-3 rounded-lg text-xs font-bold border transition shrink-0 flex items-center gap-1 ${
                    listeningTarget === "main"
                      ? "bg-red-600 border-red-400 text-white animate-pulse"
                      : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200"
                  } disabled:opacity-40`}
                >
                  <span>{listeningTarget === "main" ? "⏹" : "🎤"}</span>
                  <span>{listeningTarget === "main" ? "중지" : "음성"}</span>
                </button>

                <textarea
                  rows={2}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      submitJudgeTurn();
                    }
                  }}
                  disabled={loading}
                  placeholder={
                    listeningTarget === "main"
                      ? `🎙️ [${currentJudgeSlot.side} 측] 말씀하시는 내용이 실시간 입력됩니다...`
                      : `[${currentJudgeSlot.side} 측] 변론을 자유롭게 입력하세요 (최대 ${MAX_INPUT_LENGTH.toLocaleString()}자 · 줄바꿈 Shift+Enter)`
                  }
                  maxLength={MAX_INPUT_LENGTH}
                  className={`flex-1 bg-slate-900 border focus:outline-none rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-slate-500 resize-none leading-relaxed ${
                    listeningTarget === "main"
                      ? "border-red-500 ring-1 ring-red-500/40"
                      : currentJudgeSlot.side === "찬성"
                      ? "border-cyan-500/50 focus:border-cyan-400"
                      : "border-rose-500/50 focus:border-rose-400"
                  }`}
                />

                <button
                  type="button"
                  onClick={submitJudgeTurn}
                  disabled={!input.trim() || loading}
                  className={`px-5 py-3 rounded-lg text-sm font-semibold text-white transition disabled:opacity-40 shrink-0 ${
                    currentJudgeSlot.side === "찬성"
                      ? "bg-cyan-600 hover:bg-cyan-500"
                      : "bg-rose-600 hover:bg-rose-500"
                  }`}
                >
                  발언 등록
                </button>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500 px-1">
                <span>
                  {listeningTarget === "main"
                    ? "🔴 마이크 녹음 중 — 말을 마친 뒤 [중지] 또는 [발언 등록]을 누르세요."
                    : `총 ${judgeMaxTurns}회(각 ${judgeMaxTurns / 2}번) 교대 발언 후 AI 판사가 점수와 승자를 선고합니다.`}
                </span>
                <span
                  className={
                    input.length >= MAX_INPUT_LENGTH - 50 ? "text-amber-400 font-semibold" : ""
                  }
                >
                  {input.length.toLocaleString()} / {MAX_INPUT_LENGTH.toLocaleString()}자
                </span>
              </div>
            </div>
          ) : !judgment ? (
            <button
              type="button"
              onClick={requestJudgment}
              disabled={loading}
              className="w-full bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 disabled:opacity-50 text-slate-950 py-3.5 rounded-lg text-sm font-black transition shadow-lg"
            >
              {loading
                ? "AI 판사가 승패 및 설득력 점수 산출 중..."
                : "⚖️ 양측 변론 종료! AI 판사 최종 판결 듣기"}
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => launchArena(activeTopic)}
                className="flex-1 py-3 px-4 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 text-sm font-bold transition"
              >
                같은 주제로 재심(한 판 더) 하기
              </button>
              <button
                type="button"
                onClick={() => setStep("lobby")}
                className="py-3 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium transition"
              >
                다른 주제 고르기
              </button>
            </div>
          )}
        </footer>
      </div>
    </main>
  );
}