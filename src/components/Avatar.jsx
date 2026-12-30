export function getInitials(name = '') {
  const parts = String(name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Avatar({ name, photoURL, color = '#B8D4EA', size = 'md' }) {
  return (
    <span
      className={`avatar avatar-${size}`}
      style={{ backgroundColor: photoURL ? '#22222E' : color }}
      aria-label={name || 'User avatar'}
    >
      {photoURL ? (
        <img src={photoURL} alt={name || 'Avatar'} referrerPolicy="no-referrer" />
      ) : (
        getInitials(name)
      )}
    </span>
  );
}
