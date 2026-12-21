import './brand-mark.css';

/** Artist-supplied artwork; crop transparent wordmark margins with CSS only. */
export function BrandMark() {
  return <span className="brand-mark" aria-hidden="true">
    <img className="brand-mark-symbol" src="/brand/ozi-logo.png" alt="" width="256" height="256" />
    <span className="brand-mark-title"><img src="/brand/ozi-brand-horizon.png" alt="" width="1000" height="500" /></span>
  </span>;
}
