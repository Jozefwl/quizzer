import QRCode from 'qrcode';
import { useMemo } from 'react';
import { useI18n } from '../i18n/I18n.jsx';

const QUIET = 4; // empty border, scanners need it

/** Always black on white. Phones read a coloured or inverted code badly. */
export function QrCode({ url }) {
  const { t } = useI18n();
  const { size, path } = useMemo(() => {
    const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
    let squares = '';
    for (let y = 0; y < modules.size; y++) {
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) squares += `M${x + QUIET} ${y + QUIET}h1v1h-1z`;
    }
    return { size: modules.size + 2 * QUIET, path: squares };
  }, [url]);

  return (
    <svg className="qr" role="img" aria-label={t('qr_alt')} data-url={url} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} /><path fill="#000" d={path} />
    </svg>
  );
}
