
import React, { useState, useCallback, useEffect } from 'react';
import { generatePlot, generateScript, generateImage, generateCharacterSheet, generateIdeas, generateInstagramPost, regeneratePanelScript } from './services/geminiService';
import type { FullScript, PanelScript, Character, Plot, SavedComic } from './types';
import ComicPanel from './components/ComicPanel';
import Spinner from './components/Spinner';
import SavesModal from './components/SavesModal';

const artStyles = [
  '명랑만화 (기본)',
  '아메리칸 코믹스',
  '웹툰 스타일',
  '감성 인디 스타일',
  '감성 일러스트',
];

const categories = [
  '일상 공감 및 개그 만화',
  '시사 풍자 만화',
  '판타지/SF',
  '스릴러/호러',
  '로맨스/드라마',
  '인생 명언/좋은 글귀',
];

const panelCounts = [1, 2, 4, 6, 8, 12];

type Step = 'STEP_1_TOPIC' | 'STEP_1_5_PLOT' | 'STEP_2_SCRIPT' | 'STEP_3_CHARACTERS' | 'STEP_4_COMIC';

const StepIndicator: React.FC<{ currentStep: Step }> = ({ currentStep }) => {
    const steps = [
        { id: 'STEP_1_TOPIC', title: '주제 선정' },
        { id: 'STEP_1_5_PLOT', title: '플롯 확인' },
        { id: 'STEP_2_SCRIPT', title: '대본 편집' },
        { id: 'STEP_3_CHARACTERS', title: '등장인물 확인' },
        { id: 'STEP_4_COMIC', title: '만화 생성' }
    ];
    const currentStepIndex = steps.findIndex(s => s.id === currentStep);

    return (
        <div className="flex justify-center items-center my-8 w-full max-w-5xl mx-auto">
            {steps.map((step, index) => (
                <React.Fragment key={step.id}>
                    <div className="flex items-center">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg transition-colors ${index <= currentStepIndex ? 'bg-orange-500 text-white' : 'bg-gray-200 text-gray-500'}`}>
                            {index + 1}
                        </div>
                        <span className={`ml-3 font-semibold transition-colors ${index <= currentStepIndex ? 'text-orange-600' : 'text-gray-500'}`}>{step.title}</span>
                    </div>
                    {index < steps.length - 1 && (
                        <div className={`flex-1 h-1 mx-4 transition-colors ${index < currentStepIndex ? 'bg-orange-500' : 'bg-gray-200'}`}></div>
                    )}
                </React.Fragment>
            ))}
        </div>
    );
};

const resizeImageForStorage = (base64Image: string, maxSize: number): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.src = `data:image/png;base64,${base64Image}`;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let { width, height } = img;

      if (width > height) {
        if (width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        }
      } else {
        if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return reject(new Error('Could not get canvas context for resizing'));
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.8).split(',')[1]);
    };
    img.onerror = (err) => reject(err);
  });
};


const App: React.FC = () => {
  const [topic, setTopic] = useState<string>('');
  const [artStyle, setArtStyle] = useState<string>(artStyles[0]);
  const [category, setCategory] = useState<string>(categories[0]);
  const [panelCount, setPanelCount] = useState<number>(4);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [script, setScript] = useState<FullScript | null>(null);
  const [images, setImages] = useState<(string | null)[]>(Array(4).fill(null));
  const [isGeneratingPlot, setIsGeneratingPlot] = useState<boolean>(false);
  const [isGeneratingScript, setIsGeneratingScript] = useState<boolean>(false);
  const [isGeneratingSheets, setIsGeneratingSheets] = useState<boolean>(false);
  const [generatingImageIndex, setGeneratingImageIndex] = useState<number | null>(null);
  const [isGeneratingAllImages, setIsGeneratingAllImages] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isGeneratingIdeas, setIsGeneratingIdeas] = useState<boolean>(false);
  const [suggestedIdeas, setSuggestedIdeas] = useState<string[]>([]);
  const [currentStep, setCurrentStep] = useState<Step>('STEP_1_TOPIC');
  const [instagramPost, setInstagramPost] = useState<{description: string; hashtags: string} | null>(null);
  const [isGeneratingPost, setIsGeneratingPost] = useState<boolean>(false);
  const [regeneratingPanelScriptIndex, setRegeneratingPanelScriptIndex] = useState<number | null>(null);
  const [isSavesModalOpen, setIsSavesModalOpen] = useState(false);
  const [savedComics, setSavedComics] = useState<SavedComic[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    try {
      const savesJson = localStorage.getItem('ai-comic-generator-saves');
      const loadedComics: SavedComic[] = savesJson ? JSON.parse(savesJson) : [];
      setSavedComics(loadedComics);
    } catch (e) {
      console.error("Failed to load comics from storage on startup", e);
      setError("저장된 만화를 불러오는 데 실패했습니다.");
    }
  }, []);

  const handleReset = () => {
    setTopic('');
    setPanelCount(4);
    // Keep artStyle and category
    setPlot(null);
    setScript(null);
    setImages(Array(4).fill(null));
    setIsGeneratingPlot(false);
    setIsGeneratingScript(false);
    setIsGeneratingSheets(false);
    setGeneratingImageIndex(null);
    setIsGeneratingAllImages(false);
    setError(null);
    setSuggestedIdeas([]);
    setCurrentStep('STEP_1_TOPIC');
    setInstagramPost(null);
    setIsGeneratingPost(false);
  };

  const drawTextOnImage = useCallback((base64Image: string, panel: PanelScript, panelIndex: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = `data:image/png;base64,${base64Image}`;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Could not get canvas context'));
        }
  
        ctx.drawImage(img, 0, 0);
  
        if (!panel.dialogue || panel.dialogue === '없음') {
            resolve(canvas.toDataURL('image/png').split(',')[1]);
            return;
        }

        const isQuoteGenre = category === '인생 명언/좋은 글귀';
        
        let text = panel.dialogue;
        let fontSize: number;
        let fontStyle: string;
        let textAlign: CanvasTextAlign = 'left';
        let textBaseline: CanvasTextBaseline = 'top'; // 'top'으로 기준을 통일하여 위치 계산을 일관성 있게 만듭니다.
        let padding = canvas.width * 0.04;
        
        if (isQuoteGenre) {
            textAlign = 'center';
            padding = canvas.width * 0.05;
            const isLastPanel = panelIndex === panelCount - 1;
            
            if (isLastPanel) {
                fontSize = Math.max(24, canvas.width / 22); // 마지막 컷 폰트 크기를 키움
                fontStyle = `bold ${fontSize}px 'Nanum Gothic', sans-serif`;
            } else {
                fontSize = Math.max(16, canvas.width / 30);
                fontStyle = `bold ${fontSize}px 'Noto Sans KR', sans-serif`;
            }
        } else {
            text = `${panel.character}: ${panel.dialogue}`;
            fontSize = Math.max(16, canvas.width / 28);
            fontStyle = `bold ${fontSize}px 'Noto Sans KR', sans-serif`;
        }

        ctx.font = fontStyle;
        ctx.textAlign = textAlign;
        ctx.textBaseline = textBaseline;

        const maxWidth = canvas.width - (padding * 2);

        const words = text.split(' ');
        let line = '';
        const lines = [];
        for(let n = 0; n < words.length; n++) {
            const testLine = line + words[n] + ' ';
            const metrics = ctx.measureText(testLine);
            const testWidth = metrics.width;
            if (testWidth > maxWidth && n > 0) {
                lines.push(line.trim());
                line = words[n] + ' ';
            } else {
                line = testLine;
            }
        }
        lines.push(line.trim());
        const lineHeight = fontSize * 1.4; // 줄 간격을 넓혀 가독성 향상

        if (isQuoteGenre) {
            const isLastPanel = panelIndex === panelCount - 1;
            const totalTextHeight = lines.length * lineHeight;
            
            let y: number;
            if (isLastPanel) {
                // 마지막 컷: 이미지 하단 절반의 중앙에 텍스트 블록을 배치하여 강조
                const bottomHalfStart = canvas.height / 2;
                y = bottomHalfStart + ((canvas.height / 2) - totalTextHeight) / 2;
            } else {
                // 중간 컷(나레이션): 하단에 배치
                y = canvas.height - totalTextHeight - padding;
            }

            for (const currentLine of lines) {
                const x = canvas.width / 2;
                
                ctx.shadowColor = 'rgba(0,0,0,0.7)';
                ctx.shadowBlur = 8;
                ctx.shadowOffsetX = 2;
                ctx.shadowOffsetY = 2;

                if (isLastPanel) {
                    // 마지막 컷 명언에는 검은색 외곽선을 추가하여 어떤 배경에서도 선명하게 보이도록 함
                    ctx.strokeStyle = 'black';
                    ctx.lineWidth = Math.max(2, fontSize / 8); // 폰트 크기에 비례하는 외곽선 두께
                    ctx.strokeText(currentLine, x, y);
                }
                
                ctx.fillStyle = 'white';
                ctx.fillText(currentLine, x, y);
                y += lineHeight;
            }
        } else {
            const boxHeight = (lines.length * lineHeight) + padding;
            const boxY = canvas.height - boxHeight - padding;
    
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.fillRect(padding, boxY, maxWidth, boxHeight);
    
            for(let i = 0; i < lines.length; i++) {
                const currentLine = lines[i].trim();
                const yPos = boxY + (padding / 2) + (i * lineHeight);
                let xPos = padding + (padding / 2);
        
                if (i === 0 && currentLine.startsWith(panel.character + ':')) {
                    const characterPart = `${panel.character}: `;
                    const dialoguePart = currentLine.substring(characterPart.length);
            
                    ctx.fillStyle = '#F97316';
                    ctx.fillText(characterPart, xPos, yPos);
            
                    const characterMetrics = ctx.measureText(characterPart);
                    xPos += characterMetrics.width;
            
                    ctx.fillStyle = '#000000';
                    ctx.fillText(dialoguePart, xPos, yPos);
                } else {
                    ctx.fillStyle = '#000000';
                    ctx.fillText(currentLine, xPos, yPos);
                }
            }
        }

        resolve(canvas.toDataURL('image/png').split(',')[1]);
      };
      img.onerror = (err) => reject(err);
    });
  }, [category, panelCount]);

  const handleGenerateIdeas = useCallback(async () => {
    setIsGeneratingIdeas(true);
    setError(null);
    setSuggestedIdeas([]);
    try {
      const ideas = await generateIdeas(category);
      setSuggestedIdeas(ideas);
    } catch (err) {
      setError(err instanceof Error ? err.message : '아이디어 추천 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setIsGeneratingIdeas(false);
    }
  }, [category]);

  const handleGeneratePlot = useCallback(async () => {
    if (!topic.trim()) {
      setError('주제를 입력해주세요.');
      return;
    }
    setIsGeneratingPlot(true);
    setError(null);
    setPlot(null);
    try {
      const generatedPlot = await generatePlot(topic, category, panelCount);
      setPlot(generatedPlot);
      setCurrentStep('STEP_1_5_PLOT');
    } catch (err) {
      setError(err instanceof Error ? err.message : '플롯 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setIsGeneratingPlot(false);
    }
  }, [topic, category, panelCount]);

  const handleGenerateScript = useCallback(async () => {
    if (!plot) {
      setError('플롯이 없습니다. 먼저 플롯을 생성해주세요.');
      return;
    }
    setIsGeneratingScript(true);
    setError(null);
    setScript(null);
    setImages(Array(panelCount).fill(null));
    try {
      const generatedScript = await generateScript(topic, category, panelCount, plot);
      if(generatedScript.panels.length !== panelCount){
        throw new Error(`AI가 ${panelCount}컷 만화 대본을 생성하지 못했습니다. 다시 시도해주세요.`);
      }
      setScript(generatedScript);
      setCurrentStep('STEP_2_SCRIPT');
    } catch (err) {
      setError(err instanceof Error ? err.message : '대본 생성 중 오류가 발생했습니다.');
      console.error(err);
      setCurrentStep('STEP_1_5_PLOT'); // Go back to plot step on error
    } finally {
      setIsGeneratingScript(false);
    }
  }, [topic, category, panelCount, plot]);
  
  const handleGenerateCharacterSheets = useCallback(async () => {
    if (!script) return;
    setIsGeneratingSheets(true);
    setError(null);
    try {
        const sheetPromises = script.characters.map(char => 
            generateCharacterSheet(char.description, artStyle)
        );
        const sheetImages = await Promise.all(sheetPromises);
        
        const updatedCharacters = script.characters.map((char, index) => ({
            ...char,
            sheetImage: sheetImages[index],
        }));
        const finalScript = { ...script, characters: updatedCharacters };
        setScript(finalScript);
        setCurrentStep('STEP_3_CHARACTERS');
    } catch (err) {
      setError(err instanceof Error ? err.message : '캐릭터 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
        setIsGeneratingSheets(false);
    }
  }, [script, artStyle]);


  const handleGenerateImage = useCallback(async (panelIndex: number) => {
    if (!script) return;
    setGeneratingImageIndex(panelIndex);
    setError(null);
    try {
      const panel = script.panels[panelIndex];
      const rawImageBytes = await generateImage(panel.description, script.characters, artStyle);
      const imageWithText = await drawTextOnImage(rawImageBytes, panel, panelIndex);

      setImages(prevImages => {
        const newImages = [...prevImages];
        newImages[panelIndex] = imageWithText;
        return newImages;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '이미지 생성 중 오류가 발생했습니다.');
      console.error(err);
    } finally {
      setGeneratingImageIndex(null);
    }
  }, [script, drawTextOnImage, artStyle]);

  const handleGenerateInstagramPost = useCallback(async (currentTopic: string, currentScript: FullScript) => {
    setIsGeneratingPost(true);
    try {
        const post = await generateInstagramPost(currentTopic, currentScript);
        setInstagramPost(post);
    } catch (err) {
        console.error("Failed to generate Instagram post:", err);
    } finally {
        setIsGeneratingPost(false);
    }
  }, []);
  
  const handleGenerateAllImages = useCallback(async () => {
    if (!script) return;
    
    setIsGeneratingAllImages(true);
    setError(null);
    setInstagramPost(null);

    const newImages = [...images];

    try {
      for (let i = 0; i < script.panels.length; i++) {
        // Skip if image already exists
        if (newImages[i]) continue;

        setGeneratingImageIndex(i);
        const panel = script.panels[i];
        
        try {
          const rawImageBytes = await generateImage(panel.description, script.characters, artStyle);
          const imageWithText = await drawTextOnImage(rawImageBytes, panel, i);
          newImages[i] = imageWithText;
          setImages([...newImages]);
        } catch (panelError) {
          console.error(`Error generating image for panel ${i + 1}:`, panelError);
          setError(`패널 ${i + 1} 이미지 생성 중 오류가 발생하여 중단되었습니다.`);
          // Stop generation on first error to avoid cascading failures
          throw panelError;
        }
      }
      handleGenerateInstagramPost(topic, script);
    } catch (err) {
      // Error is already set in the loop, or set it here for other errors
      if (!error) {
        setError(err instanceof Error ? err.message : '전체 이미지 생성 중 오류가 발생했습니다.');
      }
      console.error(err);
    } finally {
      setIsGeneratingAllImages(false);
      setGeneratingImageIndex(null);
    }
  }, [script, artStyle, drawTextOnImage, images, topic, handleGenerateInstagramPost, error]);

  const handleDownload = useCallback(async (layout: 'grid' | 'horizontal' | 'vertical') => {
    if (!images.every(img => img)) {
      setError("모든 이미지가 생성되어야 저장할 수 있습니다.");
      return;
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError("캔버스를 생성할 수 없습니다.");
      return;
    }

    const imageElements = await Promise.all(images.map(imgData => {
      return new Promise<HTMLImageElement>((resolve) => {
        const img = new Image();
        img.src = `data:image/png;base64,${imgData}`;
        img.onload = () => resolve(img);
      });
    }));

    const panelWidth = imageElements[0].width;
    const panelHeight = imageElements[0].height;
    const gap = 20;

    if (layout === 'grid' && panelCount === 4) {
      canvas.width = panelWidth * 2 + gap;
      canvas.height = panelHeight * 2 + gap;
    } else if (layout === 'horizontal') {
      canvas.width = panelWidth * panelCount + gap * (panelCount - 1);
      canvas.height = panelHeight;
    } else { // vertical
      canvas.width = panelWidth;
      canvas.height = panelHeight * panelCount + gap * (panelCount - 1);
    }
    
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (layout === 'grid' && panelCount === 4) {
      ctx.drawImage(imageElements[0], 0, 0);
      ctx.drawImage(imageElements[1], panelWidth + gap, 0);
      ctx.drawImage(imageElements[2], 0, panelHeight + gap);
      ctx.drawImage(imageElements[3], panelWidth + gap, panelHeight + gap);
    } else if (layout === 'horizontal') {
      imageElements.forEach((img, i) => ctx.drawImage(img, i * (panelWidth + gap), 0));
    } else {
      imageElements.forEach((img, i) => ctx.drawImage(img, 0, i * (panelHeight + gap)));
    }

    const link = document.createElement('a');
    link.download = `${panelCount}-cut-comic-${layout}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();

  }, [images, panelCount]);

  const handleDownloadIndividual = useCallback(() => {
    if (!images.every(img => img)) {
      setError("모든 이미지가 생성되어야 저장할 수 있습니다.");
      return;
    }

    images.forEach((imgData, index) => {
      if (imgData) {
        const link = document.createElement('a');
        link.download = `${panelCount}-cut-comic-panel-${index + 1}.png`;
        link.href = `data:image/png;base64,${imgData}`;
        link.click();
      }
    });
  }, [images, panelCount]);
  
  const handleCopyToClipboard = useCallback((text: string, type: '설명' | '해시태그') => {
    navigator.clipboard.writeText(text).then(() => {
        alert(`${type}이(가) 클립보드에 복사되었습니다!`);
    }).catch(err => {
        setError('클립보드 복사에 실패했습니다. 브라우저 설정을 확인해주세요.');
        console.error('Copy to clipboard failed:', err);
    });
  }, []);

  const handlePlotChange = (field: keyof Plot, value: string) => {
    if (!plot) return;
    setPlot({ ...plot, [field]: value });
  };

  const handleCharacterChange = (index: number, field: keyof Character, value: string) => {
    if (!script) return;
    const newCharacters = [...script.characters];
    newCharacters[index] = { ...newCharacters[index], [field]: value };
    setScript({ ...script, characters: newCharacters });
  };
  
  const handlePanelChange = (index: number, field: keyof PanelScript, value: string) => {
    if (!script) return;
    const newPanels = [...script.panels];
    const newPanel = { ...newPanels[index], [field]: value };
    newPanels[index] = newPanel;
    setScript({ ...script, panels: newPanels });
  };

  const handleRegeneratePanelScript = useCallback(async (panelIndex: number) => {
    if (!script || !plot) return;
    setRegeneratingPanelScriptIndex(panelIndex);
    setError(null);
    try {
        const newPanelScript = await regeneratePanelScript(script, panelIndex, plot);
        
        const newPanels = [...script.panels];
        newPanels[panelIndex] = { ...newPanelScript, panel: panelIndex + 1 };
        
        setScript({ ...script, panels: newPanels });
    } catch (err) {
        setError(err instanceof Error ? err.message : `패널 ${panelIndex + 1} 대본 재생성 중 오류가 발생했습니다.`);
        console.error(err);
    } finally {
        setRegeneratingPanelScriptIndex(null);
    }
  }, [script, plot]);

  const openSavesModal = useCallback(() => {
    try {
        const savesJson = localStorage.getItem('ai-comic-generator-saves');
        const loadedComics: SavedComic[] = savesJson ? JSON.parse(savesJson) : [];
        setSavedComics(loadedComics);
        setIsSavesModalOpen(true);
    } catch (e) {
        console.error("Failed to load comics from storage", e);
        setError("저장된 만화를 불러오는 데 실패했습니다.");
    }
  }, []);

  const handleSaveComic = useCallback(async () => {
    if (!plot || !script || !images.every(img => img)) {
      setError("만화가 완전히 생성되지 않아 저장할 수 없습니다.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const MAX_SIZE = 512;

      const resizedPanelImagesPromises = images.map(img =>
        img ? resizeImageForStorage(img, MAX_SIZE) : Promise.resolve(null)
      );
      const resizedPanelImages = await Promise.all(resizedPanelImagesPromises);

      const resizedCharactersPromises = script.characters.map(async (char) => {
        if (char.sheetImage) {
          const resizedSheet = await resizeImageForStorage(char.sheetImage, MAX_SIZE);
          return { ...char, sheetImage: resizedSheet };
        }
        return char;
      });
      const resizedCharacters = await Promise.all(resizedCharactersPromises);

      const scriptForSaving = { ...script, characters: resizedCharacters };
      
      const newSave: SavedComic = {
        id: Date.now().toString(),
        createdAt: new Date().toISOString(),
        topic, artStyle, category, panelCount, plot,
        script: scriptForSaving,
        images: resizedPanelImages,
      };

      const currentSavesJson = localStorage.getItem('ai-comic-generator-saves');
      const currentSaves: SavedComic[] = currentSavesJson ? JSON.parse(currentSavesJson) : [];
      
      const newSaves = [newSave, ...currentSaves];
      setSavedComics(newSaves);
      localStorage.setItem('ai-comic-generator-saves', JSON.stringify(newSaves));
      alert('만화가 성공적으로 저장되었습니다!');
    } catch (e) {
      console.error("Failed to save comic", e);
      setError("만화 저장에 실패했습니다. 브라우저 저장 공간이 부족할 수 있습니다. 이미지를 압축했지만, 여전히 용량이 클 수 있습니다.");
    } finally {
      setIsSaving(false);
    }
  }, [topic, artStyle, category, panelCount, plot, script, images]);
  
  const handleLoadComic = useCallback((id: string) => {
    const comicToLoad = savedComics.find(c => c.id === id);
    if (comicToLoad) {
      setTopic(comicToLoad.topic);
      setArtStyle(comicToLoad.artStyle);
      setCategory(comicToLoad.category);
      setPanelCount(comicToLoad.panelCount);
      setPlot(comicToLoad.plot);
      setScript(comicToLoad.script);
      setImages(comicToLoad.images);
      
      setCurrentStep('STEP_4_COMIC');
      setError(null);
      setInstagramPost(null);
      setSuggestedIdeas([]);
      setIsSavesModalOpen(false);
    }
  }, [savedComics]);

  const handleDeleteComic = useCallback((id: string) => {
    if (!window.confirm("정말로 이 만화를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.")) {
      return;
    }
    try {
      const updatedComics = savedComics.filter(c => c.id !== id);
      localStorage.setItem('ai-comic-generator-saves', JSON.stringify(updatedComics));
      setSavedComics(updatedComics);
    } catch (e) {
      console.error("Failed to delete comic", e);
      setError("만화 삭제에 실패했습니다.");
    }
  }, [savedComics]);

  const getPlaceholderPanels = useCallback((): PanelScript[] => {
    return Array.from({ length: panelCount }, (_, i) => ({
        panel: i + 1,
        character: '',
        description: '만화의 플롯을 먼저 생성해주세요.',
        dialogue: ''
    }));
  }, [panelCount]);
  
  const panelsToRender = script ? script.panels : getPlaceholderPanels();
  const isBusy = isGeneratingPlot || isGeneratingScript || isGeneratingSheets || generatingImageIndex !== null || isGeneratingAllImages || isGeneratingIdeas || regeneratingPanelScriptIndex !== null || isSaving;
  const allImagesGenerated = images.length > 0 && images.every(img => img !== null);
  
  const topicPlaceholder = category === '인생 명언/좋은 글귀' 
    ? "여기에 명언을 입력하세요... (예: 'Stay hungry, Stay foolish.')"
    : "예: 요즘 물가 상승에 대한 나의 생각... 또는 아이디어를 추천받으세요!";

  return (
    <div className="container mx-auto p-4 md:p-8 font-sans bg-amber-50 min-h-screen">
       <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Gugi&family=Nanum+Gothic:wght@700&family=Nanum+Myeongjo:wght@700&family=Noto+Sans+KR:wght@400;700&display=swap');
        body { font-family: 'Noto Sans KR', sans-serif; }
      `}</style>
      <header className="text-center mb-8">
        <h1 className="text-4xl md:text-5xl font-bold text-orange-600" style={{ fontFamily: "'Gugi', cursive" }}>
          AI 만능 만화 생성기
        </h1>
        <p className="text-slate-600 mt-2">
          다양한 스타일과 장르로 나만의 만화를 만들어보세요.
        </p>
      </header>
      
      {currentStep === 'STEP_1_TOPIC' && (
        <div className="max-w-2xl mx-auto mb-8 text-center">
          <button
            onClick={openSavesModal}
            className="px-6 py-3 bg-indigo-500 text-white font-bold rounded-lg hover:bg-indigo-600 transition-transform transform hover:scale-105 shadow-md"
          >
            📚 저장된 만화 불러오기
          </button>
        </div>
      )}
      
      <StepIndicator currentStep={currentStep} />

      <main>
        {error && (
          <div className="max-w-2xl mx-auto my-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg text-center">
            <strong>오류:</strong> {error}
          </div>
        )}

        {currentStep === 'STEP_1_TOPIC' && (
            <div className="max-w-2xl mx-auto p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    만화 컷 수 선택
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {panelCounts.map(count => (
                        <button
                            key={count}
                            onClick={() => setPanelCount(count)}
                            disabled={isBusy}
                            className={`p-3 font-bold rounded-lg transition-colors border-2 ${panelCount === count ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-orange-500 border-orange-200 hover:bg-orange-100'}`}
                        >
                           {count === 1 ? '1컷 장면' : `${count}컷`}
                        </button>
                    ))}
                  </div>
                </div>
                <div className="mb-4">
                  <label htmlFor="style-select" className="block text-sm font-medium text-gray-700 mb-1">
                    그림 스타일 선택
                  </label>
                  <select
                    id="style-select"
                    value={artStyle}
                    onChange={(e) => setArtStyle(e.target.value)}
                    className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition bg-white text-black"
                    disabled={isBusy}
                  >
                    {artStyles.map(style => <option key={style} value={style}>{style}</option>)}
                  </select>
                </div>
                <div className="mb-4">
                <label htmlFor="category-select" className="block text-sm font-medium text-gray-700 mb-1">
                    만화 장르(내용) 선택
                </label>
                <div className="flex items-center gap-2">
                    <select
                    id="category-select"
                    value={category}
                    onChange={(e) => {
                        setCategory(e.target.value);
                        setSuggestedIdeas([]);
                    }}
                    className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition bg-white text-black"
                    disabled={isBusy}
                    >
                    {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                    <button
                        onClick={handleGenerateIdeas}
                        disabled={isBusy}
                        className="flex-shrink-0 px-4 py-3 bg-teal-500 text-white font-bold rounded-lg hover:bg-teal-600 transition-colors disabled:bg-gray-400 w-14 h-14 flex items-center justify-center"
                        title="선택한 장르에 맞는 아이디어를 추천받습니다."
                    >
                        {isGeneratingIdeas ? <Spinner /> : <span className="text-2xl">💡</span>}
                    </button>
                </div>
                </div>

                {suggestedIdeas.length > 0 && (
                <div className="mb-4 p-4 bg-amber-100 rounded-lg border border-amber-200">
                    <h4 className="font-bold text-orange-800 mb-2">이런 주제는 어때요? (클릭하여 선택)</h4>
                    <div className="flex flex-wrap gap-2">
                        {suggestedIdeas.map((idea, index) => (
                            <button 
                                key={index}
                                onClick={() => setTopic(idea)} 
                                className="text-sm text-left px-3 py-1 bg-white rounded-full hover:bg-orange-100 border border-orange-200 transition-colors shadow-sm text-orange-800"
                            >
                            {idea}
                            </button>
                        ))}
                    </div>
                </div>
                )}

                <textarea
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={topicPlaceholder}
                className="w-full p-3 border-2 border-orange-200 rounded-lg focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition resize-none"
                rows={3}
                disabled={isBusy}
                />
                <button
                onClick={handleGeneratePlot}
                disabled={isBusy}
                className="w-full mt-4 px-6 py-3 bg-orange-500 text-white font-bold text-lg rounded-lg hover:bg-orange-600 transition-transform transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center"
                >
                {isGeneratingPlot ? <><Spinner /><span className="ml-2">플롯 생성중...</span></> : '플롯 생성하기'}
                </button>
            </div>
        )}
        
        {currentStep === 'STEP_1_5_PLOT' && plot && (
          <div className="max-w-2xl mx-auto mt-8 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
              <h3 className="text-2xl font-bold text-center text-orange-800 mb-6">생성된 플롯 확인 및 편집</h3>
              
              <div className="mb-4">
                  <label htmlFor="plot-title" className="block text-lg font-bold text-orange-700 mb-2">제목</label>
                  <input
                      id="plot-title"
                      type="text"
                      value={plot.title}
                      onChange={(e) => handlePlotChange('title', e.target.value)}
                      className="w-full p-2 border border-orange-200 rounded-md font-bold text-slate-800 focus:ring-orange-400 focus:border-orange-400"
                      placeholder="만화 제목"
                  />
              </div>

              <div>
                  <label htmlFor="plot-synopsis" className="block text-lg font-bold text-orange-700 mb-2">시놉시스 (줄거리)</label>
                  <textarea
                      id="plot-synopsis"
                      value={plot.synopsis}
                      onChange={(e) => handlePlotChange('synopsis', e.target.value)}
                      className="w-full p-2 border border-orange-200 rounded-md text-sm text-slate-600 resize-y focus:ring-orange-400 focus:border-orange-400"
                      rows={8}
                      placeholder="만화 줄거리"
                  />
              </div>
              
              <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
                  <button onClick={() => setCurrentStep('STEP_1_TOPIC')} className="px-6 py-3 bg-gray-300 text-gray-800 font-bold rounded-lg hover:bg-gray-400 transition">
                      주제/설정 변경
                  </button>
                  <button onClick={handleGeneratePlot} disabled={isBusy} className="px-6 py-3 bg-orange-400 text-white font-bold rounded-lg hover:bg-orange-500 transition disabled:bg-gray-400 flex items-center justify-center">
                      {isGeneratingPlot ? <><Spinner /><span className="ml-2">재생성중...</span></> : '플롯 다시 생성하기'}
                  </button>
                  <button onClick={handleGenerateScript} disabled={isBusy} className="px-6 py-3 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition disabled:bg-gray-400 flex items-center justify-center">
                      {isGeneratingScript ? <><Spinner /><span className="ml-2">대본 생성중...</span></> : '플롯 확정 및 대본 생성'}
                  </button>
              </div>
          </div>
        )}

        {currentStep === 'STEP_2_SCRIPT' && script && (
          <div className="max-w-4xl mx-auto mt-8 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
              <h3 className="text-2xl font-bold text-center text-orange-800 mb-6">생성된 대본 편집</h3>
              
              <div className="mb-8">
                  <h4 className="font-bold text-lg text-orange-700 mb-3 border-b-2 border-orange-200 pb-2">등장인물</h4>
                  <div className="space-y-3">
                      {script.characters.map((char, index) => (
                          <div key={index} className="p-4 bg-amber-50 rounded-lg shadow-sm space-y-2">
                              <input
                                  type="text"
                                  value={char.name}
                                  onChange={(e) => handleCharacterChange(index, 'name', e.target.value)}
                                  className="w-full p-2 border border-orange-200 rounded-md font-bold text-slate-800 focus:ring-orange-400 focus:border-orange-400"
                                  placeholder="캐릭터 이름"
                              />
                              <textarea
                                  value={char.description}
                                  onChange={(e) => handleCharacterChange(index, 'description', e.target.value)}
                                  className="w-full p-2 border border-orange-200 rounded-md text-sm text-slate-600 resize-none focus:ring-orange-400 focus:border-orange-400"
                                  rows={2}
                                  placeholder="캐릭터 설명"
                              />
                          </div>
                      ))}
                  </div>
              </div>

              <div>
                  <h4 className="font-bold text-lg text-orange-700 mb-3 border-b-2 border-orange-200 pb-2">{panelCount}컷 대본</h4>
                  <div className="space-y-4">
                      {script.panels.map((panel, index) => (
                          <div key={panel.panel} className="p-4 bg-amber-50 rounded-lg shadow-sm space-y-2">
                              <div className="flex justify-between items-center">
                                <p className="font-bold text-slate-800">패널 #{panel.panel}</p>
                                <button
                                    onClick={() => handleRegeneratePanelScript(index)}
                                    disabled={isBusy}
                                    className="px-3 py-1 bg-orange-100 text-orange-700 font-semibold rounded-lg hover:bg-orange-200 transition text-sm flex items-center gap-1 disabled:bg-gray-200 disabled:text-gray-500"
                                    title="이 컷의 대본만 다시 생성하기"
                                >
                                    {regeneratingPanelScriptIndex === index ? <Spinner /> : <>🔄 <span className="hidden sm:inline">이 컷만 재생성</span></>}
                                </button>
                              </div>
                              <textarea
                                  value={panel.description}
                                  onChange={(e) => handlePanelChange(index, 'description', e.target.value)}
                                  className="w-full p-2 border border-orange-200 rounded-md text-sm text-slate-600 resize-none focus:ring-orange-400 focus:border-orange-400"
                                  rows={3}
                                  placeholder="장면 묘사"
                              />
                                <textarea
                                  value={panel.dialogue}
                                  onChange={(e) => handlePanelChange(index, 'dialogue', e.target.value)}
                                  className="w-full p-2 border border-orange-200 rounded-md text-sm text-slate-800 bg-white resize-none focus:ring-orange-400 focus:border-orange-400"
                                  rows={2}
                                  placeholder="대사 (없으면 '없음' 입력)"
                              />
                          </div>
                      ))}
                  </div>
              </div>
              
              <div className="mt-8 flex flex-col sm:flex-row justify-center gap-4">
                  <button onClick={() => setCurrentStep('STEP_1_5_PLOT')} className="px-6 py-3 bg-gray-300 text-gray-800 font-bold rounded-lg hover:bg-gray-400 transition">
                      플롯 수정
                  </button>
                  <button onClick={handleGenerateScript} disabled={isBusy} className="px-6 py-3 bg-orange-400 text-white font-bold rounded-lg hover:bg-orange-500 transition disabled:bg-gray-400 flex items-center justify-center">
                      {isGeneratingScript ? <><Spinner /><span className="ml-2">재생성중...</span></> : '대본 다시 생성 (같은 플롯)'}
                  </button>
                  <button onClick={handleGenerateCharacterSheets} disabled={isBusy} className="px-6 py-3 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition disabled:bg-gray-400 flex items-center justify-center">
                      {isGeneratingSheets ? <><Spinner /><span className="ml-2">캐릭터 생성중...</span></> : '수정 완료 및 캐릭터 생성'}
                  </button>
              </div>
          </div>
        )}

        {currentStep === 'STEP_3_CHARACTERS' && script?.characters && (
          <div className="max-w-4xl mx-auto mt-8 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
            <h3 className="text-2xl font-bold text-center text-orange-800 mb-6">등장인물 확인</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {script.characters.map(char => (
                <div key={char.name} className="flex flex-col items-center text-center p-4 bg-amber-50 rounded-lg shadow-sm border border-orange-100">
                  {char.sheetImage ? (
                    <img src={`data:image/png;base64,${char.sheetImage}`} alt={`${char.name} 시트`} className="w-32 h-32 object-cover rounded-full border-4 border-orange-200 mb-3" />
                  ) : (
                    <div className="w-32 h-32 bg-gray-200 rounded-full flex items-center justify-center border-4 border-orange-200 mb-3">
                      <Spinner />
                    </div>
                  )}
                  <div>
                    <p className="font-bold text-lg text-orange-700">{char.name}</p>
                    <p className="text-sm text-slate-600 mt-1">{char.description}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 flex justify-center gap-4">
                <button onClick={handleReset} className="px-6 py-3 bg-gray-400 text-white font-bold rounded-lg hover:bg-gray-500 transition">
                    처음부터 다시하기
                </button>
                <button onClick={() => setCurrentStep('STEP_4_COMIC')} className="px-6 py-3 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition">
                    만화 생성하러 가기
                </button>
            </div>
          </div>
        )}

        {currentStep === 'STEP_4_COMIC' && (
            <>
                <div className="max-w-4xl mx-auto mt-6 text-center">
                    <button
                        onClick={handleGenerateAllImages}
                        disabled={isBusy || allImagesGenerated}
                        className="px-8 py-3 bg-green-500 text-white font-bold text-lg rounded-lg hover:bg-green-600 transition-transform transform hover:scale-105 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center mx-auto"
                    >
                        {isGeneratingAllImages ? <><Spinner /><span className="ml-2">생성중...</span></> : '모든 이미지 한번에 생성'}
                    </button>
                </div>
                
                <div className="mt-8 flex flex-col items-center gap-4 w-full">
                    <div className="w-full max-w-2xl space-y-4">
                        {panelsToRender.map((panel, index) => (
                            <ComicPanel
                                key={panel.panel}
                                panel={panel}
                                imageData={images[index]}
                                isLoading={generatingImageIndex === index || (isGeneratingAllImages && generatingImageIndex === index)}
                                onGenerateImage={() => handleGenerateImage(index)}
                                isScriptGenerated={!!script}
                            />
                        ))}
                    </div>
                </div>

                {allImagesGenerated && (
                    <>
                    <div className="max-w-4xl mx-auto mt-10 p-6 bg-white rounded-xl shadow-lg border-2 border-orange-100">
                        <h3 className="text-xl font-bold text-center text-orange-800 mb-4">만화 저장 및 공유</h3>
                        <div className="flex justify-center items-center gap-4 flex-wrap">
                        {panelCount === 4 && (
                            <button onClick={() => handleDownload('grid')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                                바둑판 (2x2) 저장
                            </button>
                        )}
                        <button onClick={() => handleDownload('horizontal')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            가로 연속 저장
                        </button>
                        <button onClick={() => handleDownload('vertical')} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            세로 연속 저장
                        </button>
                        <button onClick={handleDownloadIndividual} className="px-5 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition">
                            개별 파일로 저장
                        </button>
                         <button 
                            onClick={handleSaveComic} 
                            disabled={isBusy}
                            className="px-5 py-2 bg-purple-500 text-white font-semibold rounded-lg hover:bg-purple-600 transition flex items-center gap-2 disabled:bg-gray-400"
                         >
                            {isSaving ? (
                              <>
                                <Spinner />
                                <span className="ml-2">저장 중...</span>
                              </>
                            ) : (
                              <>
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v12a2 2 0 01-2 2H7a2 2 0 01-2-2V4zm3 0a1 1 0 00-1 1v2a1 1 0 001 1h4a1 1 0 001-1V5a1 1 0 00-1-1H8z" />
                                </svg>
                                작업 내용 저장
                              </>
                            )}
                        </button>
                        </div>
                    </div>
                    
                    <div className="max-w-4xl mx-auto mt-10 p-6 bg-white rounded-xl shadow-lg border-2 border-teal-100">
                        <h3 className="text-xl font-bold text-center text-teal-800 mb-4">인스타그램 포스트 추천</h3>
                        {isGeneratingPost && (
                            <div className="flex flex-col items-center justify-center text-teal-600">
                            <Spinner />
                            <p className="mt-2">게시물 내용과 해시태그를 생성하고 있어요...</p>
                            </div>
                        )}
                        {instagramPost && !isGeneratingPost && (
                            <div className="space-y-6">
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                <h4 className="font-bold text-teal-700">추천 설명</h4>
                                <button onClick={() => handleCopyToClipboard(instagramPost.description, '설명')} className="px-4 py-1.5 bg-teal-500 text-white text-sm font-semibold rounded-lg hover:bg-teal-600 transition">
                                    설명 복사
                                </button>
                                </div>
                                <p className="p-4 bg-teal-50 rounded-lg text-gray-800 whitespace-pre-wrap">{instagramPost.description}</p>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-2">
                                <h4 className="font-bold text-teal-700">추천 해시태그</h4>
                                <button onClick={() => handleCopyToClipboard(instagramPost.hashtags, '해시태그')} className="px-4 py-1.5 bg-teal-500 text-white text-sm font-semibold rounded-lg hover:bg-teal-600 transition">
                                    해시태그 복사
                                </button>
                                </div>
                                <p className="p-4 bg-teal-50 rounded-lg text-teal-800 font-mono text-sm break-words">{instagramPost.hashtags}</p>
                            </div>
                            </div>
                        )}
                    </div>
                    </>
                )}
                 <div className="mt-8 text-center">
                    <button onClick={handleReset} className="px-6 py-3 bg-gray-400 text-white font-bold rounded-lg hover:bg-gray-500 transition">
                        처음부터 다시하기
                    </button>
                </div>
            </>
        )}
      </main>

      <SavesModal
        isOpen={isSavesModalOpen}
        onClose={() => setIsSavesModalOpen(false)}
        comics={savedComics}
        onLoad={handleLoadComic}
        onDelete={handleDeleteComic}
      />

      <footer className="text-center mt-12 text-slate-500 text-sm">
        <p>Powered by Google Gemini</p>
      </footer>
    </div>
  );
};

export default App;
