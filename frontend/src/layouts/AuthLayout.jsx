import { Outlet } from 'react-router-dom';

export default function AuthLayout() {
  return (
    <div className="auth">
      <section className="auth-hero">
        <div className="auth-brand"><span className="brand-mark" /> Finance Dashboard</div>
        <div className="auth-copy">
          <h1>See where your money goes.</h1>
          <p>Track income and spending, set budgets, and stay in control of your savings.</p>
        </div>
        {/* Decorative shape only; carries no data. */}
        <svg className="auth-curve" viewBox="0 0 800 300" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="fillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.45" />
              <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 250 C90 235 130 180 210 190 S330 250 410 170 S560 60 640 100 S760 40 800 20 V300 H0 Z" fill="url(#fillGrad)" />
          <path d="M0 250 C90 235 130 180 210 190 S330 250 410 170 S560 60 640 100 S760 40 800 20" fill="none" stroke="#c4b5fd" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </section>
      <section className="auth-panel"><Outlet /></section>
    </div>
  );
}
