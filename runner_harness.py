"""
Subprocess runner harness for executing Class 10 Python programs cleanly.

Supports:
- Real-time stdout/stderr capture
- Interactive input() prompts via control markers over stdout + stdin pipe
- Browser-rendered SVG capture for Turtle Graphics (Section 4.4)
- Browser-rendered SVG chart capture fallback for Matplotlib/Seaborn/Plotly (Section 4.7)
"""

import atexit
import builtins
import json
import math
import os
import sys
import types

INPUT_PREFIX = "\x00__INPUT_REQ__:"
VISUAL_PREFIX = "\x00__VISUAL_SVG__:"


def _emit_marker(prefix: str, payload: dict) -> None:
    sys.stdout.flush()
    sys.stdout.write(f"\n{prefix}{json.dumps(payload)}\x00\n")
    sys.stdout.flush()


def _install_interactive_input() -> None:
    # On serverless deployments a process cannot stay alive between requests.
    # PYCLASS_INPUTS (JSON list) replays the program with the answers collected
    # so far. When the list is exhausted, report the prompt and exit cleanly.
    feed = None
    raw_feed = os.environ.get("PYCLASS_INPUTS")
    if raw_feed is not None:
        try:
            parsed = json.loads(raw_feed)
            feed = [str(x) for x in parsed] if isinstance(parsed, list) else []
        except Exception:
            feed = []
    feed_state = {"index": 0}

    def custom_input(prompt=""):
        prompt_text = str(prompt) if prompt is not None else ""
        if prompt_text:
            sys.stdout.write(prompt_text)
            sys.stdout.flush()
        if feed is not None:
            idx = feed_state["index"]
            if idx < len(feed):
                feed_state["index"] = idx + 1
                return feed[idx]
            _emit_marker(INPUT_PREFIX, {"prompt": prompt_text})
            raise SystemExit(0)
        _emit_marker(INPUT_PREFIX, {"prompt": prompt_text})
        line = sys.stdin.readline()
        if line == "":
            raise EOFError("End of input stream")
        return line.rstrip("\r\n")

    builtins.input = custom_input


def _install_turtle_shim() -> None:
    """Provide an SVG-rendering turtle module for the web playground."""
    turtle_mod = types.ModuleType("turtle")

    class _Scene:
        def __init__(self):
            self.elements = []
            self.last_turtle = None
            self.emitted = False

        def emit(self):
            if self.emitted or (not self.elements and self.last_turtle is None):
                return
            self.emitted = True
            svg_parts = [
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-250 -200 500 400" '
                'style="width:100%;max-width:520px;height:340px;background:#0d1117;border-radius:10px;border:1px solid #30363d;">',
                '<line x1="-250" y1="0" x2="250" y2="0" stroke="#1f2937" stroke-width="1" stroke-dasharray="4,4"/>',
                '<line x1="0" y1="-200" x2="0" y2="200" stroke="#1f2937" stroke-width="1" stroke-dasharray="4,4"/>',
            ]
            svg_parts.extend(self.elements)
            if self.last_turtle and self.last_turtle._visible:
                t = self.last_turtle
                tx, ty = t._x, -t._y
                ang = -t._angle
                svg_parts.append(
                    f'<g transform="translate({tx:.2f},{ty:.2f}) rotate({ang:.2f})">'
                    f'<polygon points="10,0 -6,-5 -3,0 -6,5" fill="{t._pen_color}" stroke="#ffffff" stroke-width="1"/>'
                    f"</g>"
                )
            svg_parts.append("</svg>")
            _emit_marker(VISUAL_PREFIX, {"kind": "turtle", "title": "Turtle Graphics Output", "svg": "".join(svg_parts)})

    scene = _Scene()
    atexit.register(scene.emit)

    class Turtle:
        def __init__(self, _internal=False):
            self._x = 0.0
            self._y = 0.0
            self._angle = 0.0
            self._pen_down = True
            self._pen_color = "#58a6ff"
            self._fill_color = "#58a6ff"
            self._filling = False
            self._fill_points = []
            self._visible = True
            self._shape = "classic"
            if not _internal:
                scene.last_turtle = self

        def _move_to(self, nx: float, ny: float):
            scene.last_turtle = self
            if self._pen_down:
                scene.elements.append(
                    f'<line x1="{self._x:.2f}" y1="{-self._y:.2f}" '
                    f'x2="{nx:.2f}" y2="{-ny:.2f}" '
                    f'stroke="{self._pen_color}" stroke-width="2" stroke-linecap="round"/>'
                )
            if self._filling:
                self._fill_points.append((nx, -ny))
            self._x, self._y = nx, ny

        def forward(self, distance):
            rad = math.radians(self._angle)
            self._move_to(self._x + distance * math.cos(rad), self._y + distance * math.sin(rad))

        fd = forward

        def backward(self, distance):
            self.forward(-distance)

        bk = backward
        back = backward

        def right(self, angle):
            self._angle = (self._angle - angle) % 360

        rt = right

        def left(self, angle):
            self._angle = (self._angle + angle) % 360

        lt = left

        def heading(self):
            return self._angle

        def goto(self, x, y=None):
            if y is None and isinstance(x, (tuple, list)):
                x, y = x[0], x[1]
            self._move_to(float(x), float(y))

        setpos = goto
        setposition = goto

        def penup(self):
            self._pen_down = False

        pu = penup
        up = penup

        def pendown(self):
            self._pen_down = True

        pd = pendown
        down = pendown

        def color(self, *args):
            if args:
                self._pen_color = str(args[0])
                if len(args) > 1:
                    self._fill_color = str(args[1])
                else:
                    self._fill_color = str(args[0])
            return self._pen_color

        pencolor = color

        def fillcolor(self, *args):
            if args:
                self._fill_color = str(args[0])
            return self._fill_color

        def begin_fill(self):
            self._filling = True
            self._fill_points = [(self._x, -self._y)]

        def end_fill(self):
            if self._filling and len(self._fill_points) >= 3:
                pts = " ".join(f"{px:.2f},{py:.2f}" for px, py in self._fill_points)
                scene.elements.append(
                    f'<polygon points="{pts}" fill="{self._fill_color}" fill-opacity="0.75" '
                    f'stroke="{self._pen_color}" stroke-width="1.5"/>'
                )
            self._filling = False
            self._fill_points = []

        def circle(self, radius):
            scene.last_turtle = self
            cx = self._x - radius * math.sin(math.radians(self._angle))
            cy = self._y + radius * math.cos(math.radians(self._angle))
            fill = self._fill_color if self._filling else "none"
            opacity = "0.8" if self._filling else "1"
            scene.elements.append(
                f'<circle cx="{cx:.2f}" cy="{-cy:.2f}" r="{abs(radius):.2f}" '
                f'fill="{fill}" fill-opacity="{opacity}" stroke="{self._pen_color}" stroke-width="2"/>'
            )

        def shape(self, name=None):
            if name is None:
                return self._shape
            self._shape = str(name)

        def hideturtle(self):
            self._visible = False

        ht = hideturtle

        def showturtle(self):
            self._visible = True

        st = showturtle

        def speed(self, s=None):
            return s

    _default_turtle = Turtle(_internal=True)

    for fn_name in [
        "forward", "fd", "backward", "bk", "back", "right", "rt", "left", "lt",
        "heading", "goto", "setpos", "setposition", "penup", "pu", "up",
        "pendown", "pd", "down", "color", "pencolor", "fillcolor",
        "begin_fill", "end_fill", "circle", "shape", "hideturtle", "ht",
        "showturtle", "st", "speed",
    ]:
        setattr(turtle_mod, fn_name, getattr(_default_turtle, fn_name))

    turtle_mod.Turtle = Turtle
    turtle_mod.done = scene.emit
    turtle_mod.mainloop = scene.emit
    turtle_mod.exitonclick = scene.emit

    sys.modules["turtle"] = turtle_mod


def _install_chart_shims() -> None:
    """Install lightweight SVG chart shims ONLY for visualization libraries not installed locally."""
    palette = ["#58a6ff", "#3fb950", "#f78166", "#d2a8ff", "#ffa657", "#79c0ff"]

    def _to_list(seq):
        if hasattr(seq, "tolist"):
            return seq.tolist()
        return list(seq)

    def _svg_wrap(inner: str, title: str = "Chart Output") -> str:
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 320" '
            'style="width:100%;max-width:540px;height:320px;background:#0d1117;border-radius:10px;border:1px solid #30363d;">'
            f'<text x="260" y="26" text-anchor="middle" fill="#e6edf3" font-size="14" font-family="sans-serif" font-weight="600">{title}</text>'
            + inner
            + "</svg>"
        )

    def _render_chart(kind: str, x_vals, y_vals, title: str, xlabel: str, ylabel: str):
        inner = []
        if kind == "pie":
            vals = [float(v) for v in y_vals]
            total = sum(vals) or 1.0
            cx, cy, r = 200, 170, 95
            angle = -math.pi / 2
            for idx, val in enumerate(vals):
                slice_ang = 2 * math.pi * (val / total)
                x1 = cx + r * math.cos(angle)
                y1 = cy + r * math.sin(angle)
                x2 = cx + r * math.cos(angle + slice_ang)
                y2 = cy + r * math.sin(angle + slice_ang)
                large = 1 if slice_ang > math.pi else 0
                col = palette[idx % len(palette)]
                inner.append(
                    f'<path d="M{cx},{cy} L{x1:.2f},{y1:.2f} A{r},{r} 0 {large},1 {x2:.2f},{y2:.2f} Z" '
                    f'fill="{col}" stroke="#0d1117" stroke-width="2"/>'
                )
                lbl = str(x_vals[idx]) if idx < len(x_vals) else f"Item {idx+1}"
                pct = (val / total) * 100
                ly = 85 + idx * 24
                inner.append(f'<rect x="340" y="{ly-10}" width="12" height="12" rx="3" fill="{col}"/>')
                inner.append(
                    f'<text x="360" y="{ly}" fill="#c9d1d9" font-size="12" font-family="sans-serif">{lbl} ({pct:.1f}%)</text>'
                )
                angle += slice_ang
        else:
            ox, oy, w, h = 65, 260, 410, 200
            inner.append(f'<line x1="{ox}" y1="{oy}" x2="{ox+w}" y2="{oy}" stroke="#484f58" stroke-width="1.5"/>')
            inner.append(f'<line x1="{ox}" y1="{oy}" x2="{ox}" y2="{oy-h}" stroke="#484f58" stroke-width="1.5"/>')
            if xlabel:
                inner.append(f'<text x="{ox + w/2}" y="302" text-anchor="middle" fill="#8b949e" font-size="12" font-family="sans-serif">{xlabel}</text>')
            if ylabel:
                inner.append(f'<text x="18" y="{oy - h/2}" text-anchor="middle" fill="#8b949e" font-size="12" font-family="sans-serif" transform="rotate(-90 18 {oy - h/2})">{ylabel}</text>')

            nums = [float(v) for v in y_vals] if y_vals else [0.0]
            max_y = max(nums) if max(nums) > 0 else 1.0
            n = max(len(nums), 1)

            if kind == "bar":
                bar_w = max(16, min(54, (w / n) * 0.6))
                step = w / n
                for idx, val in enumerate(nums):
                    bh = (val / max_y) * (h - 15)
                    bx = ox + idx * step + (step - bar_w) / 2
                    by = oy - bh
                    col = palette[idx % len(palette)]
                    inner.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" rx="4" fill="{col}"/>')
                    lbl = str(x_vals[idx]) if idx < len(x_vals) else str(idx)
                    inner.append(f'<text x="{bx + bar_w/2:.1f}" y="{oy + 18}" text-anchor="middle" fill="#c9d1d9" font-size="11" font-family="sans-serif">{lbl[:12]}</text>')
                    inner.append(f'<text x="{bx + bar_w/2:.1f}" y="{by - 6:.1f}" text-anchor="middle" fill="#8b949e" font-size="10" font-family="sans-serif">{val:g}</text>')
            else:
                pts = []
                for idx, val in enumerate(nums):
                    px = ox + (idx + 0.5) * (w / n) if n > 1 else ox + w / 2
                    py = oy - (val / max_y) * (h - 15)
                    pts.append((px, py))
                    lbl = str(x_vals[idx]) if idx < len(x_vals) else str(idx)
                    inner.append(f'<text x="{px:.1f}" y="{oy + 18}" text-anchor="middle" fill="#c9d1d9" font-size="11" font-family="sans-serif">{lbl[:10]}</text>')
                if kind == "line" and len(pts) > 1:
                    poly = " ".join(f"{px:.1f},{py:.1f}" for px, py in pts)
                    inner.append(f'<polyline points="{poly}" fill="none" stroke="#58a6ff" stroke-width="2.5"/>')
                for idx, (px, py) in enumerate(pts):
                    inner.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="5" fill="{palette[0]}" stroke="#0d1117" stroke-width="1.5"/>')
                    inner.append(f'<text x="{px:.1f}" y="{py - 9:.1f}" text-anchor="middle" fill="#8b949e" font-size="10" font-family="sans-serif">{nums[idx]:g}</text>')

        svg = _svg_wrap("".join(inner), title or "Chart Visualization")
        _emit_marker(VISUAL_PREFIX, {"kind": "chart", "title": title or "Chart Visualization", "svg": svg})

    if "matplotlib" not in sys.modules:
        try:
            import matplotlib  # noqa: F401
        except ImportError:
            mpl = types.ModuleType("matplotlib")
            pyplot = types.ModuleType("matplotlib.pyplot")
            state = {"kind": "line", "x": [], "y": [], "title": "", "xlabel": "", "ylabel": ""}

            def plot(x, y=None, *args, **kwargs):
                if y is None:
                    y_l = _to_list(x)
                    x_l = list(range(len(y_l)))
                else:
                    x_l, y_l = _to_list(x), _to_list(y)
                state.update({"kind": "line", "x": x_l, "y": y_l})

            def scatter(x, y, *args, **kwargs):
                state.update({"kind": "scatter", "x": _to_list(x), "y": _to_list(y)})

            def bar(x, height, *args, **kwargs):
                state.update({"kind": "bar", "x": _to_list(x), "y": _to_list(height)})

            def pie(sizes, labels=None, *args, **kwargs):
                y_l = _to_list(sizes)
                x_l = _to_list(labels) if labels is not None else [f"Slice {i+1}" for i in range(len(y_l))]
                state.update({"kind": "pie", "x": x_l, "y": y_l})

            def title(t):
                state["title"] = str(t)

            def xlabel(t):
                state["xlabel"] = str(t)

            def ylabel(t):
                state["ylabel"] = str(t)

            def show():
                _render_chart(state["kind"], state["x"], state["y"], state["title"], state["xlabel"], state["ylabel"])

            pyplot.plot = plot
            pyplot.scatter = scatter
            pyplot.bar = bar
            pyplot.pie = pie
            pyplot.title = title
            pyplot.xlabel = xlabel
            pyplot.ylabel = ylabel
            pyplot.show = show
            mpl.pyplot = pyplot
            sys.modules["matplotlib"] = mpl
            sys.modules["matplotlib.pyplot"] = pyplot

    try:
        import seaborn  # noqa: F401
    except ImportError:
        sb = types.ModuleType("seaborn")

        def lineplot(x=None, y=None, data=None, *args, **kwargs):
            import matplotlib.pyplot as plt
            if data is not None and isinstance(x, str) and isinstance(y, str):
                plt.plot(list(data[x]), list(data[y]))
                plt.xlabel(x)
                plt.ylabel(y)
            elif x is not None and y is not None:
                plt.plot(x, y)

        sb.lineplot = lineplot
        sys.modules["seaborn"] = sb

    try:
        import plotly.express  # noqa: F401
    except ImportError:
        pl = types.ModuleType("plotly")
        px = types.ModuleType("plotly.express")

        class _Fig:
            def __init__(self, kind, x_vals, y_vals, title, xlabel, ylabel):
                self._args = (kind, x_vals, y_vals, title, xlabel, ylabel)

            def show(self):
                _render_chart(*self._args)

        def _px_chart(kind, data_frame=None, x=None, y=None, title="", *args, **kwargs):
            if data_frame is not None:
                x_vals = list(data_frame[x]) if x else list(range(len(data_frame)))
                y_vals = list(data_frame[y]) if y else []
            else:
                x_vals = list(x) if x is not None else []
                y_vals = list(y) if y is not None else []
            return _Fig(kind, x_vals, y_vals, title or f"Plotly {kind.title()} Chart", str(x or ""), str(y or ""))

        px.scatter = lambda df=None, x=None, y=None, title="", **kw: _px_chart("scatter", df, x, y, title)
        px.line = lambda df=None, x=None, y=None, title="", **kw: _px_chart("line", df, x, y, title)
        px.bar = lambda df=None, x=None, y=None, title="", **kw: _px_chart("bar", df, x, y, title)
        pl.express = px
        sys.modules["plotly"] = pl
        sys.modules["plotly.express"] = px


def main():
    if len(sys.argv) < 2:
        sys.stderr.write("Runner error: no script path provided.\n")
        sys.exit(1)

    script_path = sys.argv[1]
    _install_interactive_input()
    _install_turtle_shim()
    _install_chart_shims()

    with open(script_path, "r", encoding="utf-8") as fh:
        source = fh.read()

    # Keep __file__ realistic inside the sandbox
    ns = {"__name__": "__main__", "__file__": os.path.basename(script_path)}
    try:
        compiled = compile(source, "student_program.py", "exec")
        exec(compiled, ns)
    except SystemExit:
        raise
    except BaseException:
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == "__main__":
    main()
