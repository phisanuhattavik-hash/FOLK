import { useState } from 'react';
import type { SilhouetteType } from '../types';

interface GarmentPreviewProps {
  imageUrl: string;
  name: string;
  silhouette: SilhouetteType;
  colorHex: string;
  colorName: string;
  className?: string;
}

function GarmentSvg({ silhouette, colorHex }: { silhouette: SilhouetteType; colorHex: string }) {
  const strokeColor = '#141413';
  const fill = colorHex || '#E5E4DF';

  switch (silhouette) {
    case 'shirt':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M84 32 L120 46 L156 32 L198 54 L214 114 L182 124 L172 80 L172 174 L68 174 L68 80 L58 124 L26 114 L42 54 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M120 46 L120 174" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.45" />
          <rect x="82" y="76" width="24" height="24" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.4" strokeOpacity="0.5" />
          <rect x="134" y="76" width="24" height="24" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.4" strokeOpacity="0.5" />
        </svg>
      );
    case 'polo':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M86 32 L120 48 L154 32 L202 56 L188 102 L168 94 L168 174 L72 174 L72 94 L52 102 L38 56 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M120 48 L120 84" stroke={strokeColor} strokeWidth="1.8" strokeOpacity="0.6" />
          <path d="M98 34 L120 50 L142 34" fill="none" stroke={strokeColor} strokeWidth="1.6" strokeOpacity="0.65" />
        </svg>
      );
    case 'hoodie':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M86 30 C95 16, 145 16, 154 30 L198 54 L216 122 L184 130 L172 82 L172 172 L68 172 L68 82 L56 130 L24 122 L42 54 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M90 118 L150 118 L158 156 L82 156 Z" fill="none" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.5" />
          <path d="M110 42 L110 72 M130 42 L130 72" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.55" />
        </svg>
      );
    case 'trousers':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M78 24 L162 24 L174 176 L132 176 L120 84 L108 176 L66 176 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M78 38 L162 38" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.5" />
          <path d="M98 38 L94 74 M142 38 L146 74" stroke={strokeColor} strokeWidth="1.4" strokeOpacity="0.45" />
        </svg>
      );
    case 'shorts':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M74 42 L166 42 L180 148 L130 148 L120 104 L110 148 L60 148 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M74 56 L166 56" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.5" />
          <path d="M96 56 L92 84 M144 56 L148 84" stroke={strokeColor} strokeWidth="1.4" strokeOpacity="0.45" />
        </svg>
      );
    case 'jacket':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M84 30 L120 42 L156 30 L200 54 L214 126 L182 134 L172 82 L172 174 L68 174 L68 82 L58 134 L26 126 L40 54 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M120 42 L120 174" stroke={strokeColor} strokeWidth="1.8" strokeOpacity="0.6" />
          <rect x="80" y="122" width="30" height="34" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.55" />
          <rect x="130" y="122" width="30" height="34" rx="2" fill="none" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.55" />
        </svg>
      );
    case 'blazer':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M86 28 L120 76 L154 28 L198 50 L212 132 L182 138 L170 84 L170 176 L70 176 L70 84 L58 138 L28 132 L42 50 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M120 76 L120 176" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.5" />
          <path d="M96 34 L106 74 L120 76 L134 74 L144 34" fill="none" stroke={strokeColor} strokeWidth="1.4" strokeOpacity="0.5" />
        </svg>
      );
    case 'cardigan':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M88 30 L120 62 L152 30 L198 54 L212 126 L182 134 L172 82 L172 174 L68 174 L68 82 L58 134 L28 126 L42 54 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M120 62 L120 174" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.55" />
        </svg>
      );
    case 'dress':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M90 24 L102 24 L120 56 L138 24 L150 24 L156 76 L176 176 L64 176 L84 76 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M84 82 L156 82" stroke={strokeColor} strokeWidth="1.8" strokeOpacity="0.55" />
        </svg>
      );
    case 'skirt':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M84 32 L156 32 L180 172 L60 172 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M82 46 L158 46" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.55" />
          <path d="M102 46 L94 172 M120 46 L120 172 M138 46 L146 172" stroke={strokeColor} strokeWidth="1.2" strokeOpacity="0.35" />
        </svg>
      );
    case 'accessory':
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M92 66 C92 26, 148 26, 148 66"
            fill="none"
            stroke={strokeColor}
            strokeWidth="3"
          />
          <path
            d="M66 66 L174 66 L166 172 L74 172 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M72 86 L168 86" stroke={strokeColor} strokeWidth="1.2" strokeOpacity="0.45" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 240 200" className="w-3/4 h-3/4 drop-shadow-sm" aria-hidden="true">
          <path
            d="M86 34 C98 46, 142 46, 154 34 L204 58 L190 100 L168 92 L168 172 L72 172 L72 92 L50 100 L36 58 Z"
            fill={fill}
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M86 34 C98 50, 142 50, 154 34" fill="none" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.5" />
        </svg>
      );
  }
}

export function GarmentPreview({
  imageUrl,
  name,
  silhouette,
  colorHex,
  colorName,
  className = '',
}: GarmentPreviewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(imageUrl && imageUrl.trim().length > 0 && !imgFailed);

  if (showImage) {
    return (
      <div className={`relative overflow-hidden bg-[#EEEDE8] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#F1F0EC] via-[#EAE8E1] to-[#E2DFD6] flex flex-col items-center justify-center p-6 ${className}`}
    >
      <GarmentSvg silhouette={silhouette} colorHex={colorHex} />
      <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-[#575652]">
        <span className="truncate">{colorName}</span>
        <span
          className="w-3 h-3 rounded-full border border-black/15 shrink-0"
          style={{ backgroundColor: colorHex }}
        />
      </div>
    </div>
  );
}
