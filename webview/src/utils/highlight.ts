import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import dart from 'highlight.js/lib/languages/dart';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import graphql from 'highlight.js/lib/languages/graphql';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import less from 'highlight.js/lib/languages/less';
import lua from 'highlight.js/lib/languages/lua';
import makefile from 'highlight.js/lib/languages/makefile';
import markdown from 'highlight.js/lib/languages/markdown';
import php from 'highlight.js/lib/languages/php';
import protobuf from 'highlight.js/lib/languages/protobuf';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import scala from 'highlight.js/lib/languages/scala';
import scss from 'highlight.js/lib/languages/scss';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import type { WordSpan } from '../../../src/types';

hljs.registerLanguage('bash', bash);
hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('csharp', csharp);
hljs.registerLanguage('css', css);
hljs.registerLanguage('dart', dart);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('go', go);
hljs.registerLanguage('graphql', graphql);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('java', java);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('kotlin', kotlin);
hljs.registerLanguage('less', less);
hljs.registerLanguage('lua', lua);
hljs.registerLanguage('makefile', makefile);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('php', php);
hljs.registerLanguage('protobuf', protobuf);
hljs.registerLanguage('python', python);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('scala', scala);
hljs.registerLanguage('scss', scss);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('swift', swift);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('yaml', yaml);

interface StyledInterval {
  start: number;
  end: number;
  className: string;
}

export interface RenderedToken {
  text: string;
  synClass: string;
  changed: boolean;
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseHljsHtml(html: string): StyledInterval[] {
  const intervals: StyledInterval[] = [];
  const stack: string[] = [];
  const tagRe = /(<\/?span[^>]*>)/g;
  let offset = 0;
  let lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    if (match.index > lastIndex) {
      const text = decodeEntities(html.slice(lastIndex, match.index));
      if (text.length > 0) {
        intervals.push({
          start: offset,
          end: offset + text.length,
          className: stack.join(' '),
        });
        offset += text.length;
      }
    }
    const tag = match[1];
    if (tag.startsWith('</')) {
      stack.pop();
    } else {
      const clsMatch = /class="([^"]+)"/.exec(tag);
      stack.push(clsMatch ? clsMatch[1] : '');
    }
    lastIndex = match.index + tag.length;
  }

  if (lastIndex < html.length) {
    const text = decodeEntities(html.slice(lastIndex));
    if (text.length > 0) {
      intervals.push({
        start: offset,
        end: offset + text.length,
        className: stack.join(' '),
      });
    }
  }

  return intervals;
}

const syntaxCache = new Map<string, StyledInterval[]>();

function getSyntaxIntervals(line: string, language: string): StyledInterval[] {
  if (!line || language === 'plaintext' || line.length > 2000 || !hljs.getLanguage(language)) {
    return [{ start: 0, end: line.length, className: '' }];
  }
  const cacheKey = `${language}\0${line}`;
  const cached = syntaxCache.get(cacheKey);
  if (cached) return cached;

  try {
    const highlighted = hljs.highlight(line, { language, ignoreIllegals: true }).value;
    const intervals = parseHljsHtml(highlighted);
    if (syntaxCache.size > 12000) {
      syntaxCache.clear();
    }
    syntaxCache.set(cacheKey, intervals);
    return intervals;
  } catch {
    return [{ start: 0, end: line.length, className: '' }];
  }
}

export function formatVisibleWhitespace(text: string): string {
  return text.replace(/ /g, '·').replace(/\t/g, '→   ');
}

export function tokenizeLine(
  line: string,
  language: string,
  wordSpans?: WordSpan[],
): RenderedToken[] {
  if (line.length === 0) {
    return [{ text: '', synClass: '', changed: false }];
  }

  const synIntervals = getSyntaxIntervals(line, language);

  if (!wordSpans || wordSpans.length === 0) {
    return synIntervals.map((iv) => ({
      text: line.slice(iv.start, iv.end),
      synClass: iv.className,
      changed: false,
    }));
  }

  // Convert wordSpans into [start, end, changed] intervals
  const diffIntervals: Array<{ start: number; end: number; changed: boolean }> = [];
  let cursor = 0;
  for (const sp of wordSpans) {
    const next = cursor + sp.text.length;
    diffIntervals.push({ start: cursor, end: next, changed: sp.changed });
    cursor = next;
  }

  // Intersect syntax intervals and diff intervals via two pointers
  const result: RenderedToken[] = [];
  let si = 0;
  let di = 0;
  let pos = 0;

  while (pos < line.length && si < synIntervals.length && di < diffIntervals.length) {
    const s = synIntervals[si];
    const d = diffIntervals[di];
    const end = Math.min(s.end, d.end, line.length);
    if (end > pos) {
      result.push({
        text: line.slice(pos, end),
        synClass: s.className,
        changed: d.changed,
      });
      pos = end;
    }
    if (s.end <= pos) si++;
    if (d.end <= pos) di++;
  }

  if (pos < line.length) {
    result.push({ text: line.slice(pos), synClass: '', changed: false });
  }

  return result;
}
