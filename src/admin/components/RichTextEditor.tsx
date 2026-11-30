import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Link as LinkIcon,
  Image as ImageIcon,
  Code,
} from 'lucide-react';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  onOpenMediaPicker?: (onSelect: (url: string, alt?: string) => void) => void;
  placeholder?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  onOpenMediaPicker,
  placeholder = 'Write content here...',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [sourceMode, setSourceMode] = useState(false);

  useEffect(() => {
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== (value || '')) {
      editorRef.current.innerHTML = value || '';
    }
  }, [value, sourceMode]);

  const exec = (cmd: string, val?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, val);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  };

  const handleInsertLink = () => {
    const url = window.prompt('Enter destination URL (e.g. https://... or /contact):', 'https://');
    if (!url) return;
    if (/^(https?:|mailto:|tel:|\/|#)/i.test(url.trim())) {
      exec('createLink', url.trim());
    }
  };

  const handleInsertImage = () => {
    if (onOpenMediaPicker) {
      onOpenMediaPicker((url, alt) => {
        exec('insertHTML', `<img src="${url}" alt="${alt || 'Solar image'}" style="max-width:100%;border-radius:12px;margin:12px 0;" />`);
      });
    } else {
      const url = window.prompt('Enter image URL:');
      if (url && (/^(https?:|\/)/i.test(url.trim()))) {
        exec('insertImage', url.trim());
      }
    }
  };

  return (
    <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
        {!sourceMode && (
          <>
            <button type="button" onClick={() => exec('bold')} title="Bold" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => exec('italic')} title="Italic" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => exec('underline')} title="Underline" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Underline className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />
            <button type="button" onClick={() => exec('formatBlock', '<h2>')} title="Heading 2" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Heading2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => exec('formatBlock', '<h3>')} title="Heading 3" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Heading3 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => exec('formatBlock', '<p>')} title="Paragraph" className="px-2 py-1 rounded text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              P
            </button>
            <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />
            <button type="button" onClick={() => exec('insertUnorderedList')} title="Bullet List" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <List className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => exec('insertOrderedList')} title="Numbered List" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <ListOrdered className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-slate-300 dark:bg-slate-700 mx-1" />
            <button type="button" onClick={handleInsertLink} title="Insert Link" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <LinkIcon className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={handleInsertImage} title="Insert Image" className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200">
              <ImageIcon className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <div className="ml-auto">
          <button
            type="button"
            onClick={() => setSourceMode(!sourceMode)}
            className={`px-2 py-1 rounded text-[11px] font-bold flex items-center gap-1 ${
              sourceMode
                ? 'bg-[#0B4F6C] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>{sourceMode ? 'Visual' : 'HTML'}</span>
          </button>
        </div>
      </div>

      {sourceMode ? (
        <textarea
          rows={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full p-4 bg-slate-950 text-emerald-300 font-mono text-xs outline-none"
          placeholder={placeholder}
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          onInput={() => {
            if (editorRef.current) onChange(editorRef.current.innerHTML);
          }}
          className="min-h-[220px] max-h-[460px] overflow-y-auto p-4 text-sm text-slate-800 dark:text-slate-100 outline-none [&_h2]:text-xl [&_h2]:font-bold [&_h2]:my-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2"
        />
      )}
    </div>
  );
};
