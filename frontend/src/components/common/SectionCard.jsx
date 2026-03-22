export default function SectionCard({ title, description, children, actions = null }) {
  return (
    <section className="content-panel">
      {title || description ? (
        <header className="panel-head">
          <div>
            {title ? <h3>{title}</h3> : null}
            {description ? <p>{description}</p> : null}
          </div>
          {actions ? <div className="panel-actions">{actions}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}
