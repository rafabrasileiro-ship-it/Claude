class_name UiKit extends RefCounted
## Pequenos construtores de controles para as telas de menu (botões grandes, legíveis em 6").

static func label(text: String, size: int, pos: Vector2, col := Color.WHITE, width := 0.0) -> Label:
	var l := Label.new()
	l.text = text
	l.position = pos
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	if width > 0.0:
		l.custom_minimum_size = Vector2(width, 0)
		l.size = Vector2(width, 0)
	return l

static func button(text: String, pos: Vector2, size: Vector2, fs: int, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.position = pos
	b.size = size
	b.custom_minimum_size = size
	b.add_theme_font_size_override("font_size", fs)
	b.pressed.connect(cb)
	return b

static func panel(pos: Vector2, size: Vector2, col := Color(0, 0, 0, 0.55)) -> ColorRect:
	var r := ColorRect.new()
	r.position = pos
	r.size = size
	r.color = col
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return r

static func money(n: int) -> String:
	var s := str(absi(n))
	var out := ""
	for i in s.length():
		if i > 0 and (s.length() - i) % 3 == 0:
			out += "."
		out += s[i]
	return ("-" if n < 0 else "") + out + " Cr"
