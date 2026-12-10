import { Link } from "react-router-dom";
export default function NotFound({ home = "/" }) {
  return (
    <section className="panel text-center py-16">
      <h1>Page not found</h1>
      <p className="muted my-4">This page is unavailable.</p>
      <Link className="button" to={home}>
        Return to dashboard
      </Link>
    </section>
  );
}
