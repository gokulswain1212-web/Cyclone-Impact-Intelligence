export default function SourceLink({ url }: { url?: string | null }) {
  if (!url) return <span>—</span>;

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return <span>Invalid source URL</span>;
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return <span>Invalid source URL</span>;
  }

  return (
    <a href={parsedUrl.toString()} target="_blank" rel="noopener noreferrer">
      Source
    </a>
  );
}
