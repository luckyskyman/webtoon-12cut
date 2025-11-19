
import { GoogleGenAI, Type, Modality } from "@google/genai";
import type { FullScript, Character, Plot, PanelScript } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable is not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const ideasSchema = {
  type: Type.OBJECT,
  properties: {
    ideas: {
      type: Type.ARRAY,
      description: "반드시 5개의 아이디어로 구성된 배열이어야 합니다.",
      minItems: 5,
      maxItems: 5,
      items: {
        type: Type.STRING,
        description: "만화 주제 아이디어"
      }
    }
  },
  required: ["ideas"]
};

const plotSchema = {
  type: Type.OBJECT,
  properties: {
    title: { 
      type: Type.STRING, 
      description: '주제를 바탕으로 한 흥미롭고 창의적인 만화 제목.' 
    },
    synopsis: { 
      type: Type.STRING, 
      description: '만화의 전체 줄거리. 기승전결 혹은 단계별(도입-전개-위기-절정-결말) 구조가 명확히 드러나야 합니다. 각 단계는 줄바꿈으로 구분해주세요.' 
    }
  },
  required: ["title", "synopsis"]
};


const instagramPostSchema = {
  type: Type.OBJECT,
  properties: {
    description: {
      type: Type.STRING,
      description: "인스타그램 게시물을 위한 감성적이고 매력적인 설명글. 이모지를 적절히 사용해주세요."
    },
    hashtags: {
      type: Type.STRING,
      description: "해시 기호(#)로 시작하고 공백으로 구분된 관련 해시태그 문자열. (예: #일상툰 #인스타툰 #공감툰)"
    },
  },
  required: ["description", "hashtags"],
};

const panelScriptSchema = {
  type: Type.OBJECT,
  properties: {
    panel: { type: Type.NUMBER },
    character: { type: Type.STRING },
    description: { type: Type.STRING },
    dialogue: { type: Type.STRING },
  },
  required: ["panel", "character", "description", "dialogue"],
};


function getIdeasPrompt(category: string): string {
    let promptCategory = `선택된 카테고리인 **'${category}'**에 딱 맞는, 독자들의 흥미를 끌 만한 구체적이고 재미있는 만화 주제 **5개**를 추천해주세요.`;

    if (category === '인생 명언/좋은 글귀') {
        promptCategory = `**'인생 명언/좋은 글귀'** 카테고리가 선택되었습니다. 이 주제를 시각적으로 아름답게 표현할 수 있는 유명한 명언이나 감동적인 글귀 5개를 추천해주세요.`;
    }

  return `
  당신은 창의적인 영감을 주는 전문가입니다.
  ${promptCategory}

  # 규칙
  1. 각 아이디어는 한 문장으로 간결하게 표현해야 합니다.
  2. 독자의 호기심이나 감성을 자극할 수 있는 창의적인 아이디어를 제안해야 합니다.
  3. JSON 형식으로만 응답해야 합니다.
  
  # 예시
  - '일상 공감 및 개그 만화' 카테고리: "배달 앱 최소주문금액을 채우려다 냉장고가 터지기 직전인 자취생의 이야기"
  - '판타지/SF' 카테고리: "마법사의 실수로 고양이와 정신이 뒤바뀐 기사의 하루"
  - '인생 명언/좋은 글귀' 카테고리: "어두운 밤하늘의 별처럼, 우리는 어둠 속에서 가장 밝게 빛난다."
  `;
}

export async function generateIdeas(category: string): Promise<string[]> {
  const prompt = getIdeasPrompt(category);

  const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
          responseMimeType: 'application/json',
          responseSchema: ideasSchema,
      },
  });

  const jsonText = response.text.trim();
  try {
      const parsed = JSON.parse(jsonText) as { ideas: string[] };
      return parsed.ideas;
  } catch (e) {
      console.error("Failed to parse ideas JSON:", jsonText);
      throw new Error("AI가 유효하지 않은 형식의 아이디어를 생성했습니다.");
  }
}

function getPlotPrompt(topic: string, category:string, panelCount: number): string {
    let categoryInstruction = '';
    if (category === '인생 명언/좋은 글귀') {
        categoryInstruction = `
        주제는 **'${topic}'** 라는 명언 또는 글귀입니다. 
        이 명언이 담고 있는 철학적, 감성적 의미를 ${panelCount}컷의 이야기로 시각적으로 해석하고 표현하는 플롯을 구상해주세요.
        - **제목**: 명언의 핵심을 담은 감성적인 제목을 지어주세요.
        - **시놉시스**: 명언의 의미를 상징하거나 은유하는 하나의 완성된 짧은 이야기를 만들어주세요. 직접적으로 명언을 설명하기보다는, 독자가 만화를 보고 자연스럽게 명언을 떠올릴 수 있도록 해야 합니다.
        `;
    } else {
        categoryInstruction = `
        주제는 **'${topic}'** 입니다. 이 주제와 **'${category}'** 카테고리에 맞춰 흥미로운 만화의 플롯을 구상해주세요.
        - **제목**: 주제에 맞는 창의적인 제목을 지어주세요.
        - **시놉시스**: ${panelCount}컷의 분량에 맞는 시놉시스(줄거리)를 작성해주세요. **컷 수가 많을수록 더 상세하고 짜임새 있는 스토리가 필요합니다.**
        `;
    }

    return `
    당신은 창의적인 스토리 작가입니다. 주어진 정보를 바탕으로 만화의 **'플롯(줄거리)'**을 구상해주세요.

    # 만화 정보
    - 카테고리: ${category}
    - 컷 수: ${panelCount}컷
    - 주제/명언: ${topic}

    # 지시사항
    ${categoryInstruction}
    
    # 공통 규칙
    1. 시놉시스는 이야기의 흐름(예: 기승전결)이 명확히 드러나도록 구조적으로 작성해야 합니다.
    2. 독자의 흥미나 감동을 끌 수 있는 요소를 포함하면 좋습니다.
    3. JSON 형식으로만 응답해주세요.

    # 예시 ('인생 명언/좋은 글귀', 4컷 기준)
    {
      "title": "가장 밝은 별",
      "synopsis": "기: 한 아이가 홀로 어두운 방 안에서 무릎을 감싸고 앉아있다.\\n승: 창 밖 밤하늘을 보지만, 구름에 가려 별 하나 보이지 않는다.\\n전: 아이가 눈을 감자, 아이의 마음 속에서 스스로가 작은 빛을 내며 별이 된다.\\n결: 아이는 평온한 표정으로 잠이 들고, 아이의 가슴팍에서 은은한 빛이 새어 나오는 모습으로 마무리된다. (어둠 속에서 가장 밝게 빛나는 존재는 자기 자신이라는 메시지)"
    }
    `;
}

export async function generatePlot(topic: string, category: string, panelCount: number): Promise<Plot> {
    const prompt = getPlotPrompt(topic, category, panelCount);
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseSchema: plotSchema,
        },
    });

    const jsonText = response.text.trim();
    try {
        return JSON.parse(jsonText) as Plot;
    } catch(e) {
        console.error("Failed to parse plot JSON:", jsonText);
        throw new Error("AI가 유효하지 않은 형식의 플롯을 생성했습니다.");
    }
}

function getScriptPrompt(topic: string, category: string, panelCount: number, plot: Plot): string {
  const baseRules = `
    # 전체 줄거리 (Plot)
    - 제목: ${plot.title}
    - 시놉시스: 
    ${plot.synopsis}

    # 공통 규칙
    1.  위에 제시된 **'전체 줄거리'**를 **반드시** 따라야 합니다. 줄거리에서 벗어나는 내용을 만들지 마세요.
    2.  각 컷(패널)별로 다음 정보를 명확하게 구분하여 제공해야 합니다:
        *   **panel**: 컷 번호 (1-${panelCount})
        *   **character**: 해당 컷에서 말하는 캐릭터의 이름. 대사가 없으면 '없음'.
        *   **description**: 해당 컷의 배경, 캐릭터의 표정, 행동, 구도에 대한 시각적 묘사. 이미지 생성을 위한 프롬프트로 사용될 것이므로 구체적이고 감성적으로 작성해주세요.
        *   **dialogue**: 캐릭터의 대사. 대사가 없다면 반드시 '없음'으로 표기해주세요.
    3.  주제/명언: "${topic}"
    4.  JSON 형식으로만 응답해주세요.
  `;

  let specificInstructions = '';

  switch (category) {
    case '일상 공감 및 개그 만화':
      specificInstructions = `
        당신은 유머러스하고 재치있는 ${panelCount}컷 만화 작가입니다. 주어진 주제와 **플롯**에 대해 독자들이 '내 얘기잖아!'하며 무릎을 탁 치게 만드는 **일상 공감 개그** 만화 대본을 작성해주세요.
        # 추가 규칙
        1. 전체적인 분위기는 밝고 경쾌해야 합니다.
        2. 캐릭터는 2~3명을 넘지 않아야 하며, 외형/성격 묘사를 포함해주세요.
        3. 캐릭터 이름은 'A대리'처럼 평범한 이름 대신, 캐릭터의 성격이나 특징을 살린 익살스러운 이름으로 지어주세요.
      `;
      break;
    case '시사 풍자 만화':
      specificInstructions = `
        당신은 시니컬하고 풍자적인 ${panelCount}컷 만화 시나리오 작가입니다. 주어진 주제와 **플롯**에 대해 냉소적인 시각을 담되, 마지막 컷에서는 독자의 허를 찌르는 **'뼈 때리는 한 방(punchline)'**이 반드시 포함된 대본을 작성해주세요.
        # 추가 규칙
        1.  전체적인 분위기는 1990년대 후반 ~ 2000년대 초반의 일상 코믹 애니메이션 스타일 (예: '명랑만화') 이어야 합니다.
        2.  캐릭터는 2~3명을 넘지 않아야 하며, 외형/성격 묘사를 포함해주세요.
      `;
      break;
    case '판타지/SF':
       specificInstructions = `
        당신은 상상력이 풍부한 판타지/SF 시나리오 작가입니다. 주어진 주제와 플롯을 바탕으로, 독자들을 환상적인 세계로 이끌 대본을 작성해주세요.
        # 추가 규칙
        1. 마법, 미래 기술, 비현실적인 존재 등에 대한 묘사를 구체적이고 흥미롭게 표현해주세요.
        2. 캐릭터는 2~4명 이내로 설정하고, 각 캐릭터의 역할과 개성을 명확히 해주세요.
        3. 세계관을 엿볼 수 있는 배경 묘사에 신경 써주세요.
      `;
      break;
    case '스릴러/호러':
       specificInstructions = `
        당신은 서스펜스를 창조하는 스릴러/호러 전문 작가입니다. 주어진 주제와 플롯을 바탕으로, 독자들의 심장을 쫄깃하게 만들 대본을 작성해주세요.
        # 추가 규칙
        1. 긴장감을 고조시키는 장면 묘사(예: 그림자, 좁은 공간, 미스터리한 사물)를 적극 활용해주세요.
        2. 대사는 짧고 함축적으로 사용하여 궁금증을 유발하세요.
        3. 반전이나 충격적인 장면을 효과적으로 배치해주세요.
        4. 캐릭터는 1~3명으로 제한하여 몰입도를 높여주세요.
      `;
      break;
    case '로맨스/드라마':
        specificInstructions = `
        당신은 인물의 감정선을 섬세하게 다루는 로맨스/드라마 작가입니다. 주어진 주제와 플롯을 바탕으로, 독자들의 마음을 설레게 하거나 울릴 수 있는 감성적인 대본을 작성해주세요.
        # 추가 규칙
        1. 캐릭터의 미묘한 표정 변화, 시선 처리, 행동을 통해 감정을 표현해주세요.
        2. 두 주인공의 관계 발전에 초점을 맞춰주세요.
        3. 배경이나 소품을 활용하여 로맨틱하거나 드라마틱한 분위기를 연출해주세요.
        4. 캐릭터는 주로 2명으로 설정하여 관계에 집중하게 만들어주세요.
      `;
      break;
    case '인생 명언/좋은 글귀':
        specificInstructions = `
        당신은 상징과 은유를 통해 깊은 메시지를 전달하는 예술가입니다. 주제로 주어진 **'명언'**과 **플롯**을 바탕으로, 감동적인 시나리오를 작성해주세요.

        # 추가 규칙
        1. 각 컷의 장면에 어울리는, 짧고 시적인 **'나레이션'**을 **'dialogue'** 필드에 작성해주세요. 이 나레이션은 이야기의 흐름을 만들고 감성을 더합니다.
        2. 단, **마지막 컷의 'dialogue'**는 반드시 사용자가 입력한 명언 원문인 **'${topic}'**으로 채워주세요. 이것이 만화의 클라이맥스입니다.
        3. 'character' 필드는 모두 **'나레이션'**으로 통일해주세요.
        4. 'description'은 한 편의 시처럼, 감성적이고 서정적으로 작성하여 장면의 분위기를 극대화해야 합니다. 빛, 색, 구도, 상징적 사물을 적극적으로 활용해주세요.
        5. 등장인물은 특정 인물보다는 '소년', '노인', '사람' 등 보편적인 존재로 묘사하는 것이 좋으며, 1~2명을 넘지 않도록 해주세요.
        6. 캐릭터 묘사(character description)는 간결하게, 상징적인 의미를 담아 작성해주세요. (예: 작은 희망을 상징하는 어린 아이)
      `;
      break;
    default:
        specificInstructions = `당신은 주어진 주제와 플롯에 맞춰 ${panelCount}컷 만화 대본을 작성하는 시나리오 작가입니다.`;
        break;
  }
  return specificInstructions + baseRules;
}


export async function generateScript(topic: string, category: string, panelCount: number, plot: Plot): Promise<FullScript> {
  const prompt = getScriptPrompt(topic, category, panelCount, plot);

  const scriptSchema = {
    type: Type.OBJECT,
    properties: {
      characters: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            description: { type: Type.STRING },
          },
          required: ["name", "description"]
        },
      },
      panels: {
        type: Type.ARRAY,
        description: `반드시 ${panelCount}개의 패널로 구성된 배열이어야 합니다.`,
        minItems: panelCount,
        maxItems: panelCount,
        items: {
          type: Type.OBJECT,
          properties: {
            panel: { type: Type.NUMBER },
            character: { type: Type.STRING },
            description: { type: Type.STRING },
            dialogue: { type: Type.STRING },
          },
          required: ["panel", "character", "description", "dialogue"],
        },
      },
    },
    required: ["characters", "panels"],
  };

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: scriptSchema,
    },
  });

  const jsonText = response.text.trim();
  try {
    return JSON.parse(jsonText) as FullScript;
  } catch (e) {
    console.error("Failed to parse script JSON:", jsonText);
    throw new Error("AI가 유효하지 않은 형식의 대본을 생성했습니다.");
  }
}

function getRegeneratePanelScriptPrompt(script: FullScript, panelIndex: number, plot: Plot): string {
    const panelToRegen = script.panels[panelIndex];
    const prevPanel = panelIndex > 0 ? script.panels[panelIndex - 1] : null;
    const nextPanel = panelIndex < script.panels.length - 1 ? script.panels[panelIndex + 1] : null;

    let context = '';
    if (prevPanel) {
        context += `\n# 이전 컷 (패널 #${prevPanel.panel}) 내용:\n- 장면묘사: ${prevPanel.description}\n- 대사: ${prevPanel.character}: ${prevPanel.dialogue}`;
    }
    if (nextPanel) {
        context += `\n# 다음 컷 (패널 #${nextPanel.panel}) 내용:\n- 장면묘사: ${nextPanel.description}\n- 대사: ${nextPanel.character}: ${nextPanel.dialogue}`;
    }

    return `
    당신은 전체 이야기의 흐름을 유지하면서 특정 부분만 수정하는 유능한 만화 시나리오 작가입니다.

    # 전체 줄거리 (Plot)
    - 제목: ${plot.title}
    - 시놉시스: ${plot.synopsis}

    # 등장인물
    ${script.characters.map(c => `- ${c.name}: ${c.description}`).join('\n')}
    ${context}

    # 지시사항
    **오직 패널 #${panelToRegen.panel}의 대본(장면 묘사, 캐릭터, 대사)만** 더 재미있고 창의적으로 다시 작성해주세요.
    - **매우 중요**: 다른 패널의 내용은 절대 변경하지 마세요.
    - 전체 줄거리와 등장인물 설정을 반드시 따라야 합니다.
    - 바로 이전 컷과 다음 컷의 내용과 자연스럽게 이어져야 합니다.
    - 결과물은 반드시 JSON 형식으로만 응답해야 합니다.
    `;
}

export async function regeneratePanelScript(script: FullScript, panelIndex: number, plot: Plot): Promise<PanelScript> {
    const prompt = getRegeneratePanelScriptPrompt(script, panelIndex, plot);
    
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            responseMimeType: 'application/json',
            responseSchema: panelScriptSchema,
        },
    });

    const jsonText = response.text.trim();
    try {
        return JSON.parse(jsonText) as PanelScript;
    } catch (e) {
        console.error("Failed to parse regenerated panel script JSON:", jsonText);
        throw new Error("AI가 유효하지 않은 형식의 패널 대본을 생성했습니다.");
    }
}

function getInstagramPostPrompt(topic: string, script: FullScript): string {
  const scriptSummary = script.panels.map(p => `컷 ${p.panel}: ${p.description} ${p.dialogue}`).join('\n');

  return `
  당신은 인스타그램 웹툰 계정을 운영하는 소셜 미디어 마케팅 전문가입니다.
  아래 제공된 만화의 주제와 대본 요약을 바탕으로, 독자들의 참여를 유도할 수 있는 매력적인 인스타그램 게시물 설명과 해시태그를 생성해주세요.

  # 만화 정보
  - 주제: ${topic}
  - 대본 요약:
  ${scriptSummary}

  # 규칙
  1. **설명 (description)**:
     - 만화 내용과 관련된 재미있거나 공감 가는 이야기를 1~3문장으로 작성해주세요.
     - 독자들이 댓글을 달고 싶게 만드는 질문을 포함하면 좋습니다.
     - 친근하고 유머러스한 톤을 유지하고, 이모지를 1~3개 적절히 사용해주세요.
  2. **해시태그 (hashtags)**:
     - #인스타툰, #웹툰, #일상툰 등 필수적인 해시태그를 포함해주세요.
     - 만화의 주제와 관련된 키워드를 해시태그로 만들어주세요.
     - 총 5~10개의 해시태그를 공백으로 구분된 단일 문자열로 제공해주세요. (예: #해시태그1 #해시태그2)
  3. JSON 형식으로만 응답해야 합니다.
  `;
}

export async function generateInstagramPost(topic: string, script: FullScript): Promise<{ description: string; hashtags: string; }> {
  const prompt = getInstagramPostPrompt(topic, script);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: instagramPostSchema,
    },
  });

  const jsonText = response.text.trim();
  try {
    return JSON.parse(jsonText) as { description: string; hashtags: string; };
  } catch (e) {
    console.error("Failed to parse Instagram post JSON:", jsonText);
    throw new Error("AI가 유효하지 않은 형식의 인스타그램 포스트를 생성했습니다.");
  }
}

function getImageStylePrompt(style: string): { styleGuide: string, outputFormat: string, role: string } {
    const commonOutputFormat = `
      *   풀 컬러 디지털 일러스트레이션 (Full-color digital illustration)
      *   **가장 중요: 이미지 안에 배경 간판, 의상의 글자 등 텍스트가 필요한 경우, 반드시 영어(English)로만 작성해야 합니다. 한국어나 다른 언어는 절대로 포함해서는 안됩니다.** 또한, 특정 국가를 연상시키는 문화적 요소(의상, 건축물 등)는 피해주세요.
    `;

    switch (style) {
        case '아메리칸 코믹스':
            return {
                role: "당신은 실버 에이지(Silver Age) 시절의 클래식한 미국 슈퍼히어로 코믹스 스타일 전문가입니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴 및 신체**: 역동적인 포즈와 각진 근육질의 체형을 강조합니다. **5~6등신** 비율을 사용합니다.
                  * **표정**: 과장되고 극적인 표정을 사용합니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **강렬하고 두꺼운 검은색 잉크 외곽선**을 사용하며, 그림자 표현을 위해 **해칭과 크로스해칭**을 적극적으로 활용합니다.
                  * **색상**: **벤데이 점(Ben-Day dots)** 패턴을 활용하여 질감을 표현하고, **강렬한 원색 위주**의 색상 팔레트를 사용합니다. 복잡한 그라데이션은 피합니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 집중선이나 효과음을 활용하여 역동성을 강조합니다.
                  * **분위기**: **극적이고, 영웅적이며, 역동적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 일본 만화/애니메이션 스타일, 얇은 선, 부드러운 파스텔 톤 색상.
                `
            };
        case '웹툰 스타일':
            return {
                role: "당신은 인기 디지털 웹툰 아티스트입니다. 현대적이고 세련된 웹툰 스타일로 매력적인 장면을 만들어냅니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴 및 신체**: **깔끔하고 매력적인** 이목구비를 가집니다. 신체 비율은 **6~7등신**으로 길고 슬림하게 표현합니다.
                  * **헤어스타일**: 트렌디하고 찰랑거리는 머릿결을 부드러운 하이라이트로 표현합니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **깨끗하고 강약이 조절된 디지털 펜 선**을 사용합니다. 외곽선은 분명하지만 너무 두껍지 않습니다.
                  * **색상**: **화사하고 채도가 높은** 색상을 주로 사용합니다. 셀 채색을 기본으로 하되, **부드러운 에어브러쉬나 그라데이션**으로 그림자를 추가하여 입체감을 줍니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 3D 모델링이나 사진 리터칭을 활용한 **현실적이면서도 단순화된 배경**을 사용합니다.
                  * **분위기**: **트렌디하고, 세련되며, 감성적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 두꺼운 잉크선, 벤데이 점, 과도하게 단순화된 2-3등신 캐릭터.
                `
            };
        case '감성 인디 스타일':
            return {
                role: "당신은 독립 애니메이션과 그림책 작가입니다. 따뜻하고 아기자기한 감성의 그림 스타일을 가지고 있습니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴 및 신체**: **단순하고 귀여운** 형태를 가집니다. **2~4등신**의 아기자기한 비율을 사용합니다. 눈, 코, 입이 단순한 점이나 선으로 표현될 수 있습니다.
                  * **표정**: 따뜻하고 부드러운 표정을 주로 짓습니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **연필이나 색연필로 그린 듯한 질감**이 느껴지는 부드러운 선을 사용합니다. 선 색상은 검은색이 아닌, 갈색이나 다른 부드러운 색일 수 있습니다.
                  * **색상**: **파스텔 톤과 낮은 채도**의 색상을 사용하여 따뜻하고 편안한 느낌을 줍니다. 수채화처럼 부드럽게 번지는 효과를 사용할 수 있습니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 캐릭터와 어우러지는 손그림 스타일의 단순한 배경.
                  * **분위기**: **아늑하고, 따뜻하며, 서정적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 날카롭고 강한 선, 높은 채도의 원색, 사실적인 묘사.
                `
            };
        case '감성 일러스트':
             return {
                role: "당신은 빛과 색을 사용하여 감동적인 순간을 포착하는 감성 일러스트레이터입니다.",
                styleGuide: `
                  ### **1. 핵심 철학:**
                  * **선보다는 빛과 분위기**: 이 스타일은 명확한 외곽선에 의존하지 않습니다. 대신, **빛과 그림자의 대비, 색의 조화**를 통해 형태와 분위기를 만들어냅니다.
                  
                  ### **2. 빛과 색상 (Light & Color):**
                  * **빛의 활용**: **부드럽고 은은하게 퍼지는 빛**을 적극적으로 사용합니다. (예: 창문으로 들어오는 햇살, 노을, 반딧불 등) 빛은 감정을 표현하는 가장 중요한 도구입니다.
                  * **색상**: **조화롭고 통일된 색상 팔레트**를 사용합니다. 특정 감정을 나타내는 색(따뜻한 색, 차가운 색)을 중심으로 장면 전체를 채색합니다.
                  * **질감**: 붓 터치가 느껴지는 **회화적인(Painterly) 질감**을 추가하여 깊이감을 더합니다.
                  
                  ### **3. 구도 및 분위기 (Composition & Vibe):**
                  * **구도**: 여백을 활용한 **서정적이고 시네마틱한 구도**를 사용합니다.
                  * **분위기**: **몽환적이고, 서정적이며, 감동적인** 느낌을 담아주세요. 마치 한 편의 영화 스틸컷처럼 보여야 합니다.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 강하고 굵은 검은색 외곽선, 셀 채색, 코믹하고 과장된 표현.
                `
            };
        case '명랑만화 (기본)':
        default:
            return {
                role: "당신은 1990년대 후반 ~ 2000년대 초반의 일상 코믹 애니메이션 스타일을 완벽하게 재현하는 전문 애니메이터입니다. 특히 **'명랑만화'** 스타일의 특징을 깊이 이해하고 있습니다.",
                styleGuide: `
                  ### **1. 캐릭터 디자인 (Character Design):**
                  * **얼굴형**: **과장되고 단순한 도형**을 기반으로 합니다. (예: 타원, 역삼각형, 땅콩 모양 등) 완벽한 미형이 아닌, 개성 있고 우스꽝스러운 느낌을 강조합니다.
                  * **눈**: 매우 작고 단순한 **검은 점** 또는 **짧은 선**으로 표현합니다. 절대 크고 반짝이는 '모에' 스타일의 눈을 그리지 마세요.
                  * **코와 입**: 코는 생략하거나 아주 작은 선으로 표현합니다. 입은 감정 표현을 위해 **크고 과장되게** 그릴 수 있습니다. 특히 웃을 때는 입이 얼굴의 큰 부분을 차지합니다.
                  * **신체 비율**: **2~3등신의 짧고 통통한** 체형입니다. 머리가 몸에 비해 매우 큽니다.
                  
                  ### **2. 선과 색상 (Line & Color):**
                  * **선**: **깨끗하고 일정한 굵기**의 검은색 외곽선을 사용합니다.
                  * **색상**: **그라데이션이나 복잡한 명암이 없는** 완벽한 **셀 채색(Cel Shading)** 방식을 사용합니다. 파스텔 톤의 밝지만 쨍하지 않은 색감을 주로 사용합니다.
                  
                  ### **3. 배경 및 분위기 (Background & Vibe):**
                  * **배경**: 캐릭터에 집중할 수 있도록 **단색 또는 매우 단순화된** 배경을 사용합니다.
                  * **분위기**: **코믹하고, 따뜻하며, 일상적인** 느낌을 담아주세요.
                `,
                outputFormat: `
                  ${commonOutputFormat}
                  *   **절대 피해야 할 요소**: 사실적인 묘사, 8등신 비율, 복잡한 명암, 화려한 배경.
                `
            };
    }
}


export async function generateCharacterSheet(characterDescription: string, style: string): Promise<string> {
    const { role, styleGuide, outputFormat } = getImageStylePrompt(style);
    
    const fullPrompt = `
    # 역할(Role)
    ${role}
    
    # 지시(Instruction)
    아래의 **'핵심 스타일 가이드'**를 **반드시 준수**하여, 주어진 **'생성할 캐릭터 정보'**에 맞는 인물 캐릭터 1명의 **캐릭터 시트**를 생성해주세요.
    
    ---
    
    ## **핵심 스타일 가이드 (Key Style Guide)**
    ${styleGuide}
    
    ---
    
    ## **생성할 캐릭터 정보 (Input Data)**
    *   **캐릭터**: ${characterDescription}
    *   **요구사항**: 전신이 잘 보이도록, 단순한 단색 배경에 캐릭터 1명만 서 있는 포즈로 그려주세요. 다른 사물이나 복잡한 배경은 포함하지 마세요.
    
    ## **출력 형식 (Output Format)**
    ${outputFormat}
    `;

  const response = await ai.models.generateImages({
    model: 'imagen-4.0-generate-001',
    prompt: fullPrompt,
    config: {
      numberOfImages: 1,
      outputMimeType: "image/png",
      aspectRatio: "1:1",
    },
  });

  if (response.generatedImages && response.generatedImages.length > 0) {
    return response.generatedImages[0].image.imageBytes;
  } else {
    throw new Error("캐릭터 시트 이미지를 생성하지 못했습니다.");
  }
}

export async function generateImage(panelDescription: string, characters: Character[], style: string): Promise<string> {
    const { role, styleGuide, outputFormat } = getImageStylePrompt(style);

    const textPrompt = `
    # 역할(Role)
    ${role}

    # 지시(Instruction)
    주어진 **'캐릭터 시트 이미지'**를 **절대적으로 참조**하여, **'장면 묘사'**에 맞는 장면을 그려주세요. 캐릭터의 외모, 의상, 스타일은 반드시 캐릭터 시트와 동일해야 합니다. 일관성이 깨지면 작업은 실패한 것입니다.

    ---
    
    ## **핵심 스타일 가이드 (Key Style Guide)**
    ${styleGuide}
    
    ---
    
    ## **생성할 장면 정보 (Input Data)**
    **장면 묘사**: ${panelDescription}
    
    ## **출력 형식 (Output Format)**
    ${outputFormat}
    **추가 규칙**: 말풍선은 절대 포함하지 마세요.
    `;

    const imageParts = characters
        .filter(c => c.sheetImage)
        .map(c => ({
            inlineData: {
                data: c.sheetImage!,
                mimeType: 'image/png',
            },
        }));

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
            parts: [
                ...imageParts,
                { text: textPrompt },
            ],
        },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    });
    
    for (const part of response.candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.mimeType.startsWith('image/')) {
            return part.inlineData.data;
        }
    }

    throw new Error("이미지를 생성하지 못했습니다. (AI 응답에서 이미지를 찾을 수 없습니다)");
}