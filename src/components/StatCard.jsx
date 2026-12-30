export default function StatCard({ label, value, subtitle, icon: Icon, tone = 'lavender', children }) {
  return (
    <div className="stat-card">
      <div className="stat-card-top">
        <span className="stat-label">{label}</span>
        {Icon && (
          <span className={`stat-icon ${tone === 'lavender' ? '' : tone}`} aria-hidden="true">
            <Icon size={15} />
          </span>
        )}
      </div>
      <div className="stat-value">{value}</div>
      {subtitle && <div className="stat-foot">{subtitle}</div>}
      {children}
    </div>
  );
}
