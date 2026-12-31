import FormContainer from "../components/forms/FormContainer";
import ReactMarkdown from "react-markdown";

const markdown = `
# About StreamWatch

StreamWatch is a platform that lets people watch videos together in real time, whether in public or private rooms.

Users can share YouTube videos or upload their own media, while synchronized playback keeps everyone watching together. Each room also includes chat and shared features that make watching with others more interactive.

Our goal is to make watching content together simple, accessible, and enjoyable, no matter where people are.`;

export default function AboutContentPage() {
  return (
    <FormContainer>
      <ReactMarkdown>
        {markdown}
      </ReactMarkdown>
    </FormContainer>
  );
}
