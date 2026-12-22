import React from 'react';
import { Download, X, FileText } from 'lucide-react';

export const MediaLightboxModal = ({ media, onClose }) => {
  if (!media) return null;

  const isVideo = media.type === 'video' || media.mimeType?.startsWith('video/');
  const isImage = media.type === 'image' || media.mimeType?.startsWith('image/');

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 animate-pop-in">
      <div className="absolute top-5 right-6 flex items-center gap-3 z-50">
        <a
          href={media.url}
          download
          target="_blank"
          rel="noreferrer"
          className="p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
        >
          <Download className="w-4 h-4" /> Download
        </a>
        <button
          onClick={onClose}
          className="p-2.5 bg-white/10 hover:bg-white/20 rounded-full text-white transition cursor-pointer"
          aria-label="Close lightbox"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="max-w-4xl max-h-[85vh] flex items-center justify-center overflow-hidden">
        {isVideo ? (
          <video
            controls
            autoPlay
            src={media.url}
            className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl"
          />
        ) : isImage ? (
          <img
            src={media.url}
            alt="Preview"
            className="max-h-[80vh] max-w-full object-contain rounded-2xl shadow-2xl"
          />
        ) : (
          <div className="bg-[#111b21] border border-white/10 rounded-3xl p-8 flex flex-col items-center gap-4 text-center shadow-2xl">
            <FileText className="w-16 h-16 text-[#00a884]" />
            <h4 className="text-lg font-bold text-white">{media.fileName || 'Attached File'}</h4>
            <a
              href={media.url}
              download
              target="_blank"
              rel="noreferrer"
              className="px-5 py-2.5 bg-[#00a884] hover:bg-[#008f6f] text-white font-semibold rounded-xl transition flex items-center gap-2 text-sm"
            >
              <Download className="w-4 h-4" /> Download File
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
