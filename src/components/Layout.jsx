export default function Layout({ activeSection, widgetBoard, workArea }) {
  return (
    <main className="main-stage" hidden={activeSection === 'canvas'}>
      <section hidden={activeSection !== 'widgets'} className="section-view is-active" aria-label="组件区">{widgetBoard}</section>
      <section hidden={activeSection !== 'work'} className="section-view is-active" aria-label="工作区">{workArea}</section>
    </main>
  );
}
