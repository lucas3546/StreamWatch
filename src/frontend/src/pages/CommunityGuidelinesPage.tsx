import FormContainer from "../components/forms/FormContainer";
import ReactMarkdown from "react-markdown";

const markdown = `# Community Guidelines

Welcome to StreamWatch! Our goal is to provide a respectful and enjoyable environment where everyone can watch and share content together.

## 1. Be Respectful
- Harassment, hate speech, threats, discrimination, and targeted abuse are prohibited.
- Respect other users' privacy, boundaries, and opinions.
- Do not impersonate other users, moderators, or staff.

## 2. Chat and Communication
- Avoid spam, flooding, unsolicited advertising, and malicious links.
- Do not use chat to harass, deceive, or disrupt other users.

## 3. Content Sharing
- Only share content you have the right or permission to distribute.
- Do not share private information or intimate material without consent.
- Malware, malicious files, and illegal content are strictly prohibited.

## 4. NSFW Content
- NSFW content must remain within designated categories and rooms.
- Never expose users to explicit content outside those areas.
- Sexual content involving minors and non-consensual intimate material are strictly prohibited.

## 5. Rooms and Moderation
- Do not intentionally disrupt shared playback, voting systems, or room activities.
- Respect room moderators and their decisions.
- Report violations instead of retaliating.
- Moderators may remove content, restrict access, or suspend accounts for violations.

## 6. Enforcement
Violations may result in warnings, temporary restrictions, or permanent account suspension, depending on their severity and frequency.

`;

export default function CommunityGuidelinesPage() {
  return (
    <FormContainer>
      <ReactMarkdown>
        {markdown}
      </ReactMarkdown>
    </FormContainer>
  );
}
