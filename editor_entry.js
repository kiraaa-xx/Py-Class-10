import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { indentUnit, syntaxHighlighting, defaultHighlightStyle, bracketMatching } from '@codemirror/language';

export function createPythonEditor(parent, initialCode, onChange) {
  const state = EditorState.create({
    doc: initialCode || '',
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightActiveLine(),
      history(),
      drawSelection(),
      bracketMatching(),
      indentUnit.of('    '),
      python(),
      oneDark,
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && onChange) {
          onChange(update.state.doc.toString());
        }
      }),
      EditorView.theme({
        '&': { height: '100%', fontSize: '14px', backgroundColor: '#0d1117' },
        '.cm-scroller': { fontFamily: '"JetBrains Mono", "Fira Code", Consolas, monospace', overflow: 'auto' },
        '.cm-gutters': { backgroundColor: '#0d1117', color: '#6e7681', borderRight: '1px solid #21262d' },
        '.cm-activeLineGutter': { backgroundColor: '#161b22', color: '#e6edf3' },
        '.cm-activeLine': { backgroundColor: 'rgba(56, 139, 253, 0.08)' }
      })
    ]
  });

  const view = new EditorView({ state, parent });
  return {
    getValue: () => view.state.doc.toString(),
    setValue: (code) => {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code || '' }
      });
    },
    focus: () => view.focus(),
    destroy: () => view.destroy()
  };
}
