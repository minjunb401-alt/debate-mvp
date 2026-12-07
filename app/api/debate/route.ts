import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action } = body;

    // 1. 논제 쟁점 팩트시트 생성
    if (action === "generate_factsheet") {
      const { topic } = body;
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `다음 토론 논제에 대해 찬성과 반대 양측이 참고할 수 있는 핵심 쟁점 힌트를 정리해줘.\n논제: ${topic}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              normalizedTopic: {
                type: Type.STRING,
                description: "깔끔하게 다듬어진 토론 논제 문장",
              },
              factSheet: {
                type: Type.STRING,
                description:
                  "찬성 측 핵심 논거 2가지와 반대 측 핵심 논거 2가지를 줄바꿈으로 구분해 간결하게 정리한 텍스트",
              },
            },
            required: ["normalizedTopic", "factSheet"],
          },
        },
      });

      const generated = JSON.parse(response.text || "{}");
      return NextResponse.json({ generated });
    }

    // 2. 1:1 과몰입 토론 (AI 선공 자동화 지원)
    if (action === "debate") {
      const { topic, factSheet, history, userSide, aiPersona } = body;
      const aiSide = userSide === "찬성" ? "반대" : "찬성";

      const personaInstruction =
        aiPersona === "eunha"
          ? `너는 '서은하'다. 감정적인 흥분 없이 낮고 차가운 톤으로 상대방 주장의 논리적 허점과 모순을 비꼬듯 조목조목 짚어내며 뼈를 때리는 냉철한 분석가 스타일이다. 반말을 사용하되 침착하고 날카롭게 3~4문장 이내로 반박해라.`
          : `너는 '강지훈'이다. 절대 논리를 굽히지 않고 혈기왕성하게 흥분하며 기세로 상대를 몰아붙이는 과몰입 열혈 토론가 스타일이다. 친한 친구와 술자리에서 핏대 세우며 싸우듯 생생한 반말 구어체로 3~4문장 이내로 강하게 맞받아쳐라.`;

      const systemInstruction = `${personaInstruction}
현재 토론 논제: "${topic}"
너의 진영: [${aiSide} 측] (상대방인 사용자는 [${userSide} 측])
참고 쟁점:
${factSheet}

규칙:
- 반드시 [${aiSide} 측] 입장만 끝까지 고수해라. 절대 양비론이나 중립을 취하지 마라.
- 3~4문장 내외로 속도감 있게 치고받아라.`;

      const isAiOpening = !history || history.length === 0;
      const contents = isAiOpening
        ? [
            {
              role: "user",
              parts: [
                {
                  text: `토론 시작이다. 네가 [${aiSide} 측] 선공이니 기선 제압하는 첫 번째 핵심 주장을 먼저 강하게 던져봐.`,
                },
              ],
            },
          ]
        : history;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents,
        config: {
          systemInstruction,
          temperature: 0.9,
        },
      });

      return NextResponse.json({ reply: response.text || "" });
    }

    // 3. 1:1 토론 종료 후 감정 폭발 최후 통첩
    if (action === "ending") {
      const { topic, factSheet, history, userSide, aiPersona } = body;
      const aiSide = userSide === "찬성" ? "반대" : "찬성";

      const personaStyle =
        aiPersona === "eunha"
          ? "서은하 특유의 싸늘하고 단호한 말투로 상대방의 4라운드 전체 논리를 한 방에 정리하며 최후 판결을 내리듯"
          : "강지훈 특유의 열받아서 씩씩대면서도 끝까지 자기 주장이 맞다고 우기는 억울하고 화끈한 말투로";

      const systemInstruction = `4라운드 1:1 토론이 방금 종료되었다.
논제: "${topic}" / 너의 진영: [${aiSide} 측] / 참고 쟁점: ${factSheet}
${personaStyle} 마지막 본심을 담아 4~5문장으로 화끈하게 마무리 멘트를 해라. 반말 구어체를 유지해라.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: history,
        config: {
          systemInstruction,
          temperature: 0.95,
        },
      });

      return NextResponse.json({ reply: response.text || "" });
    }

    // 4. AI 판사 모드: 중간 이의 제기(Objection) 즉석 판정
    if (action === "objection") {
      const { topic, targetSide, targetStatement, objectionBy, objectionReason } = body;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `토론 논제: "${topic}"
방금 발언한 측: [${targetSide} 측]
방금 발언 내용: "${targetStatement}"
이의 제기한 측: [${objectionBy} 측]
이의 제기 사유: "${objectionReason || "방금 발언의 논리적 오류와 사실관계를 검증해 주십시오."}"

위 발언에 대한 이의 제기를 엄격하고 카리스마 있는 재판관으로서 즉석 판정해줘.
논리적 비약, 허수아비 공격, 근거 없는 단정, 논점 일탈이 뚜렷하면 이의 인용(accepted: true), 정당한 의견 개진이나 반론 범위 내라면 이의 기각(accepted: false)을 선고해라.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              accepted: {
                type: Type.BOOLEAN,
                description: "이의 제기 인용 여부 (true: 이의 인용, false: 이의 기각)",
              },
              rulingTitle: {
                type: Type.STRING,
                description:
                  "예: '이의 인용! 근거 없는 일반화 오류 경고' 또는 '이의 기각! 정당한 반박 범위 내 발언'",
              },
              judgeComment: {
                type: Type.STRING,
                description: "재판관의 카리스마 있는 즉석 판정 코멘트 (2~3문장)",
              },
            },
            required: ["accepted", "rulingTitle", "judgeComment"],
          },
        },
      });

      const objectionResult = JSON.parse(response.text || "{}");
      return NextResponse.json({ objectionResult });
    }

    // 5. AI 판사 모드: 최종 판결문 및 설득력 점수 산출
    if (action === "judge") {
      const { topic, transcript } = body;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `너는 냉철하고 공정한 토론 재판관이다. 무승부는 절대 허용되지 않는다.
다음 토론 논제와 양측의 전체 변론 기록(중간 이의 제기 결과 포함)을 분석하여 최종 승자와 설득력 점수를 선고해라.

토론 논제: "${topic}"

[전체 변론 및 법정 기록]
${transcript}`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              winner: {
                type: Type.STRING,
                enum: ["찬성", "반대"],
                description: "최종 승자 진영 (반드시 '찬성' 또는 '반대' 중 하나)",
              },
              proScore: {
                type: Type.INTEGER,
                description: "찬성 측 설득력 점수 (50~98 사이의 정수)",
              },
              conScore: {
                type: Type.INTEGER,
                description: "반대 측 설득력 점수 (50~98 사이의 정수, 찬성 측과 동점 불가)",
              },
              verdictTitle: {
                type: Type.STRING,
                description: "판결의 핵심을 찌르는 한 줄 판결 요지",
              },
              proAnalysis: {
                type: Type.STRING,
                description: "찬성 측 변론의 강점과 한계 분석 (2~3문장)",
              },
              conAnalysis: {
                type: Type.STRING,
                description: "반대 측 변론의 강점과 한계 분석 (2~3문장)",
              },
              finalRuling: {
                type: Type.STRING,
                description: "승패를 가른 결정적 이유를 담은 최종 선고문 (3~4문장)",
              },
            },
            required: [
              "winner",
              "proScore",
              "conScore",
              "verdictTitle",
              "proAnalysis",
              "conAnalysis",
              "finalRuling",
            ],
          },
        },
      });

      const judgment = JSON.parse(response.text || "{}");

      // 점수와 승자 정합성 보정 (동점 방지 및 승자 점수 우위 보장)
      let proScore = Number(judgment.proScore) || 75;
      let conScore = Number(judgment.conScore) || 70;
      if (proScore === conScore) {
        if (judgment.winner === "찬성") proScore += 3;
        else conScore += 3;
      }
      const winner: "찬성" | "반대" = proScore > conScore ? "찬성" : "반대";

      return NextResponse.json({
        judgment: {
          ...judgment,
          winner,
          proScore,
          conScore,
        },
      });
    }

    return NextResponse.json({ error: "알 수 없는 요청입니다." }, { status: 400 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "서버 오류가 발생했습니다.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}