import FormContainer from "../components/forms/FormContainer";
import ReactMarkdown from "react-markdown";
import { contactEmail } from "../utils/config";

const markdown = `
# Contact

For questions, feedback, or support, email [${contactEmail}](mailto:${contactEmail}).
`;

export default function ContactPage() {
  return (
    <FormContainer>
      <ReactMarkdown>
        {markdown}
      </ReactMarkdown>
    </FormContainer>
  );
}
