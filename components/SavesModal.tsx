import React from 'react';
import type { SavedComic } from '../types';

interface SavesModalProps {
  isOpen: boolean;
  onClose: () => void;
  comics: SavedComic[];
  onLoad: (id: string) => void;
  onDelete: (id: string) => void;
}

const SavesModal: React.FC<SavesModalProps> = ({ isOpen, onClose, comics, onLoad, onDelete }) => {
  if (!isOpen) return null;

  return (
    <div 
        className="fixed inset-0 bg-black/60 backdrop-blur-sm flex justify-center items-center z-50 p-4"
        onClick={onClose}
    >
      <div 
        className="bg-amber-50 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[80vh] flex flex-col border-4 border-orange-200"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="p-5 border-b-2 border-orange-100 flex justify-between items-center flex-shrink-0">
          <h2 className="text-2xl font-bold text-orange-800">저장된 만화 목록</h2>
          <button 
            onClick={onClose} 
            className="text-gray-500 hover:text-gray-800 text-3xl font-bold"
            aria-label="닫기"
          >
            &times;
          </button>
        </header>
        <div className="p-6 overflow-y-auto">
          {comics.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-lg">저장된 만화가 없습니다.</p>
              <p className="text-gray-400 mt-2">만화를 완성하고 '작업 내용 저장' 버튼을 눌러보세요!</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {comics.map((comic) => (
                <li key={comic.id} className="bg-white p-4 rounded-lg shadow-md border border-orange-100 flex flex-col sm:flex-row items-center gap-4">
                  <div className="flex-shrink-0">
                    {comic.images[0] ? (
                      <img 
                        src={`data:image/png;base64,${comic.images[0]}`} 
                        alt={`${comic.plot.title} 썸네일`}
                        className="w-24 h-24 object-cover rounded-md border-2 border-orange-200" 
                      />
                    ) : (
                      <div className="w-24 h-24 bg-gray-200 rounded-md flex items-center justify-center text-gray-400">
                        No Image
                      </div>
                    )}
                  </div>
                  <div className="flex-grow text-center sm:text-left">
                    <h3 className="font-bold text-lg text-orange-700">{comic.plot.title}</h3>
                    <p className="text-sm text-gray-500">
                      {new Date(comic.createdAt).toLocaleString('ko-KR')} 에 저장됨
                    </p>
                    <p className="text-sm text-gray-500">
                      {comic.panelCount}컷 · {comic.artStyle} · {comic.category}
                    </p>
                  </div>
                  <div className="flex gap-2 mt-2 sm:mt-0 flex-shrink-0">
                    <button 
                      onClick={() => onLoad(comic.id)}
                      className="px-4 py-2 bg-green-500 text-white font-semibold rounded-lg hover:bg-green-600 transition text-sm"
                    >
                      불러오기
                    </button>
                    <button 
                      onClick={() => onDelete(comic.id)}
                      className="px-4 py-2 bg-red-500 text-white font-semibold rounded-lg hover:bg-red-600 transition text-sm"
                    >
                      삭제
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default SavesModal;
