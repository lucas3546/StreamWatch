import { Link } from "react-router";
import FormContainer from "../components/forms/FormContainer";

const sections = [
  { label: "About", href: "/about/project" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Community Guidelines", href: "/about/community-guidelines" },
  { label: "Contact", href: "/about/contact" },

];

export default function AboutPage() {
  return (
    <FormContainer>
      <h1>About</h1>
      <nav aria-label="About sections">
        {sections.map(({ label, href }) => (
          <Link key={href} className="sidebar-link" to={href}>
            {label}
          </Link>
        ))}
      </nav>
    </FormContainer>
  );
}
