import { Link, Outlet } from "react-router";

export default function AboutSectionLayout() {
  return (
    <>
      <nav aria-label="About navigation" className="mx-auto mt-4 max-w-3xl px-4 sm:px-7">
        <Link className="underline" to="/about">Back to About</Link>
      </nav>
      <Outlet />
    </>
  );
}
