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
      EditorView.theme({
        '&': { height: '100%', fontSize: '14px', backgroundColor: '#0b1220', color: '#dbe7ff' },
        '.cm-scroller': {
          fontFamily: '"Cascadia Code", "JetBrains Mono", "Fira Code", Consolas, monospace',
          overflow: 'auto',
          lineHeight: '1.6'
        },
        '.cm-content': { caretColor: '#facc15' },
        '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#facc15', borderLeftWidth: '2px' },
        '.cm-gutters': { backgroundColor: '#0b1220', color: '#65789a', borderRight: '1px solid #1b2940' },
        '.cm-activeLineGutter': { backgroundColor: '#13213b', color: '#f8fafc' },
        '.cm-activeLine': { backgroundColor: 'rgba(96, 165, 250, 0.09)' },
        '.cm-selectionBackground': { backgroundColor: 'rgba(96, 165, 250, 0.24)' },
        '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': {
          backgroundColor: 'rgba(96, 165, 250, 0.3)'
        },
        '.cm-matchingBracket': {
          backgroundColor: 'rgba(250, 204, 21, 0.2)',
          outline: '1px solid rgba(250, 204, 21, 0.45)'
        }
      }),
      oneDark,
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && onChange) {
          onChange(update.state.doc.toString());
        }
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
    requestMeasure: () => view.requestMeasure(),
    destroy: () => view.destroy()
  };
}
