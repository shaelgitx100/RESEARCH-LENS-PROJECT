/* From Uiverse.io by risabbir - https://uiverse.io/risabbir/old-lizard-88
 * MIT License, Copyright (c) risabbir (R. Sabbir)
 */
import './startup-loader.css';

export default function StartupLoader() {
  return (
    <main className="rl-startup-loader" role="status" aria-label="Loading ResearchLens">
      <div className="rl-startup-loader__visual" aria-hidden="true">
        <span className="rl-startup-loader__ring" />
        <span className="rl-startup-loader__ring" />
        <span className="rl-startup-loader__ring" />
        <span className="rl-startup-loader__ring" />
        <span className="rl-startup-loader__core" />
      </div>
      <span className="rl-startup-loader__label" aria-hidden="true">LOADING</span>
    </main>
  );
}
