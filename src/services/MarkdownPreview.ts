import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({ html: false, breaks: true });

// Preserve image descriptions without loading remote images from saved text.
markdown.renderer.rules.image = (tokens, index, options, env, renderer) =>
  markdown.utils.escapeHtml(
    renderer.renderInlineAsText(tokens[index].children ?? [], options, env),
  );

export function renderMarkdown(value: string): string {
  return markdown.render(value);
}
