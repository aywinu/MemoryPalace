import './ar-entry.css';

/** Entry point shown inside the original Memory Palace top bar. Navigates to the experimental page. */
export function ARClassroomButton() {
  return (
    <a className="ar-entry-button" href="/ar-classroom" title="Live AR Classroom — learn anything, anywhere (experimental)">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
        <path d="M12 8.2 15.5 10v4L12 15.8 8.5 14v-4z" /><path d="M12 12v3.8M8.5 10 12 12l3.5-2" />
      </svg>
      <span>Live AR Classroom</span>
      <em>beta</em>
    </a>
  );
}
