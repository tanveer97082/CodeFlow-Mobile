import React from 'react';
import { ProjectFile } from '../project/types';

interface CodeHighlighterProps {
  code: string;
  language: ProjectFile['language'] | 'tree';
}

const KOTLIN_KEYWORDS = new Set([
  'package',
  'import',
  'class',
  'interface',
  'object',
  'data',
  'sealed',
  'enum',
  'companion',
  'private',
  'internal',
  'override',
  'suspend',
  'fun',
  'val',
  'var',
  'lateinit',
  'const',
  'return',
  'if',
  'else',
  'when',
  'for',
  'while',
  'in',
  'is',
  'as',
  'try',
  'catch',
  'null',
  'true',
  'false',
  'this',
  'super',
  'init',
  'plugins',
  'dependencies',
  'repositories',
  'buildTypes',
  'defaultConfig',
]);

const JS_KEYWORDS = new Set([
  'function',
  'const',
  'let',
  'var',
  'return',
  'if',
  'else',
  'switch',
  'case',
  'default',
  'break',
  'try',
  'catch',
  'new',
  'typeof',
  'true',
  'false',
  'null',
]);

function renderLineTokens(line: string, language: CodeHighlighterProps['language']): React.ReactNode {
  const trimmed = line.trim();
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('/*') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('<!--')
  ) {
    return <span className="text-[#737373]">{line}</span>;
  }

  if (language === 'tree') {
    return <span className="text-[#E5E5E5]">{line}</span>;
  }

  if (language === 'xml') {
    const parts = line.split(/(<\/?[\w:.-]+|\/?>|"[^"]*")/g);
    return parts.map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('"') && part.endsWith('"')) {
        return (
          <span key={idx} className="text-[#FF8552]">
            {part}
          </span>
        );
      }
      if (part.startsWith('<') || part === '>' || part === '/>') {
        return (
          <span key={idx} className="text-[#E5E5E5] font-medium">
            {part}
          </span>
        );
      }
      return (
        <span key={idx} className="text-[#A3A3A3]">
          {part}
        </span>
      );
    });
  }

  if (language === 'yaml' || language === 'toml' || language === 'properties') {
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      return <span className="text-[#007ACC] font-semibold">{line}</span>;
    }
    const colonIdx = line.indexOf(language === 'yaml' ? ':' : '=');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx);
      const rest = line.slice(colonIdx);
      return (
        <>
          <span className="text-white font-medium">{key}</span>
          <span className="text-[#A3A3A3]">{rest}</span>
        </>
      );
    }
  }

  const keywords = language === 'javascript' ? JS_KEYWORDS : KOTLIN_KEYWORDS;
  const regex = /("(?:\\.|[^"\\])*"|@[A-Za-z_]\w*|\b[A-Za-z_]\w*\b)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('"')) {
      nodes.push(
        <span key={match.index} className="text-[#FF8552]">
          {token}
        </span>
      );
    } else if (token.startsWith('@')) {
      nodes.push(
        <span key={match.index} className="text-[#FACC15]">
          {token}
        </span>
      );
    } else if (keywords.has(token)) {
      nodes.push(
        <span key={match.index} className="text-[#007ACC] font-medium">
          {token}
        </span>
      );
    } else if (/^[A-Z][A-Za-z0-9_]*$/.test(token)) {
      nodes.push(
        <span key={match.index} className="text-white">
          {token}
        </span>
      );
    } else {
      nodes.push(
        <span key={match.index} className="text-[#D4D4D4]">
          {token}
        </span>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

export function CodeHighlighter({ code, language }: CodeHighlighterProps) {
  const lines = code.split('\n');

  return (
    <div className="overflow-x-auto bg-black font-mono text-[12.5px] leading-6">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => (
            <tr key={idx} className="hover:bg-[#0D0D0D]">
              <td
                aria-hidden="true"
                className="w-12 select-none border-r border-[#1C1C1C] px-3 text-right align-top text-[11px] text-[#525252] tabular-nums"
              >
                {idx + 1}
              </td>
              <td className="whitespace-pre px-4 align-top text-[#D4D4D4]">
                {renderLineTokens(line, language)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
