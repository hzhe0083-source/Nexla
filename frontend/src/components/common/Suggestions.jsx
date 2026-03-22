export default function Suggestions({ items, onSelect }) {
  if (!items.length) {
    return null;
  }

  return (
    <div className="suggestions">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          className="suggestion-item"
          onClick={() => onSelect(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
