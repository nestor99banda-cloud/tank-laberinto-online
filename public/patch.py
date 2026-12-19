import pathlib
root = pathlib.Path(r"C:\Users\jose\Desktop\OO2")
tank_p = root / "tank.gd"
main_p = root / "main.gd"
t = tank_p.read_text(encoding="utf-8")
if "touch_turn" not in t:
    t = t.replace("@export var move_speed: float = 175.0", "@export var move_speed: float = 175.0\nvar touch_turn: float = 0.0\nvar touch_move: float = 0.0\nvar touch_shoot: bool = false", 1)
    old = "\t\tif Input.is_key_pressed(KEY_SPACE) or Input.is_key_pressed(KEY_ENTER):\n\t\t\tshoot(^)"
    new = "\t\tturn_input = clampf(turn_input + touch_turn, -1.0, 1.0)\n\t\tmove_input = clampf(move_input + touch_move, -1.0, 1.0)\n\t\tif Input.is_key_pressed(KEY_SPACE) or Input.is_key_pressed(KEY_ENTER) or touch_shoot:\n\t\t\tshoot(^)"
    t = t.replace(old, new, 1)
    tank_p.write_text(t, encoding="utf-8")
m = main_p.read_text(encoding="utf-8")
if "touch_layer" not in m:
    m = m.replace("var ui_layer: CanvasLayer", "var ui_layer: CanvasLayer\nvar touch_layer: CanvasLayer\nvar touch_joystick: TouchJoystick\nvar touch_shoot_held: bool = false\nvar player_tank: Node2D", 1)
    m = m.replace("func _build_hud_ui(^) -^> void:", "func _build_hud_ui(^) -^> void:\n\t_build_touch_ui(^)", 1)
    extra = "\nfunc _build_touch_ui(^) -^> void:\n\tif touch_layer != null: return\n\ttouch_layer = CanvasLayer.new(^)\n\ttouch_layer.layer = 20\n\tadd_child(touch_layer)\n\ttouch_layer.visible = OS.has_feature(\"web_android\"^) or OS.has_feature(\"web_ios\"^) or DisplayServer.is_touchscreen_available(^) or OS.has_feature(\"web\"^)\n\ttouch_joystick = TouchJoystick.new(^)\n\ttouch_joystick.set_anchors_preset(Control.PRESET_BOTTOM_LEFT^)\n\ttouch_joystick.position = Vector2(24, -244^)\n\ttouch_joystick.size = Vector2(220, 220^)\n\ttouch_layer.add_child(touch_joystick^)\n\tvar b := Button.new(^)\n\tb.text = \"FUEGO\"\n\tb.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT^)\n\tb.position = Vector2(-156, -156^)\n\tb.size = Vector2(124, 124^)\n\tb.button_down.connect(func(^): touch_shoot_held = true^)\n\tb.button_up.connect(func(^): touch_shoot_held = false^)\n\ttouch_layer.add_child(b^)\n\nfunc _physics_process(_delta: float^) -^> void:\n\tif player_tank == null or not is_instance_valid(player_tank^):\n\t\tfor c in get_children(^):\n\t\t\tif c.has_method(\"shoot\"^) and not c.get(\"is_ai\"^):\n\t\t\t\tplayer_tank = c; break\n\tif player_tank != null and is_instance_valid(player_tank^) and touch_joystick != null:\n\t\tplayer_tank.touch_turn = touch_joystick.vector.x\n\t\tplayer_tank.touch_move = -touch_joystick.vector.y\n\t\tplayer_tank.touch_shoot = touch_shoot_held\n"
    main_p.write_text(m + extra, encoding="utf-8")
print("PATCH_OK")
