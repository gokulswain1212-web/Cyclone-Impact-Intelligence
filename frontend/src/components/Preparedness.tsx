const STEPS = [
  {
    level: "Watch",
    title: "72 hours out",
    items: [
      "Follow IMD bulletins twice a day.",
      "Charge phones, pack documents, water, and medicines.",
      "Clear drains and secure loose rooftop items.",
    ],
  },
  {
    level: "Alert",
    title: "24–48 hours out",
    items: [
      "Move cattle and boats inland if advised.",
      "Identify the nearest cyclone shelter.",
      "Do not go to the sea for fishing.",
    ],
  },
  {
    level: "Red Alert",
    title: "Landfall window",
    items: [
      "Evacuate if district administration orders it.",
      "Stay indoors away from windows.",
      "Use official helplines only — ignore rumours.",
    ],
  },
];

export default function Preparedness() {
  return (
    <section className="seasonal-risk">
      <div className="seasonal-grid">
        {STEPS.map((step) => (
          <article className="panel" key={step.level}>
            <div className="panel-heading">
              <div>
                <div className="panel-kicker">{step.level.toUpperCase()}</div>
                <h2>{step.title}</h2>
              </div>
            </div>
            <ul className="prep-list">
              {step.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <article className="panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">OFFICIAL CHANNELS</div>
            <h2>Use these sources first</h2>
          </div>
        </div>
        <div className="source-row">
          <div className="source-logo imd">IMD</div>
          <div>
            <strong>India Meteorological Department</strong>
            <p>
              <a href="https://mausam.imd.gov.in/" target="_blank" rel="noreferrer">
                Official cyclone track and warning bulletins
              </a>
            </p>
          </div>
        </div>
        <div className="source-row">
          <div className="source-logo data">ND</div>
          <div>
            <strong>NDMA / State disaster management</strong>
            <p>
              <a href="https://ndma.gov.in/" target="_blank" rel="noreferrer">
                National disaster guidance and official updates
              </a>
            </p>
          </div>
        </div>
        <p className="seasonal-disclaimer">
          This project does not maintain verified local shelter addresses or
          emergency contact numbers. Follow current IMD bulletins and district
          administration instructions for your location.
        </p>
        <p className="seasonal-disclaimer">
          CycloneIQ is a historical intelligence tool. It does not replace IMD
          warnings or district administration orders.
        </p>
      </article>
    </section>
  );
}
