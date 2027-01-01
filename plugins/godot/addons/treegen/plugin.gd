@tool
extends EditorPlugin

var bridge: Node
var importer := preload("import.gd").new()
var picker: EditorFileDialog

func _enter_tree():
	bridge = preload("bridge.gd").new()
	add_child(bridge)
	add_import_plugin(importer)
	add_tool_menu_item("Open TreeGen Studio", func(): OS.shell_open(bridge.ADDRESS))
	add_tool_menu_item("Import from TreeGen Studio", import_current)
	add_tool_menu_item("Create TreeGen impostor from atlas", pick_atlas)

func _exit_tree():
	remove_tool_menu_item("Open TreeGen Studio")
	remove_tool_menu_item("Import from TreeGen Studio")
	remove_tool_menu_item("Create TreeGen impostor from atlas")
	if picker: picker.queue_free()
	remove_import_plugin(importer)
	bridge.queue_free()

func call_studio(method: String, args := {}):
	return await bridge.call_studio(method, args)

func pick_atlas():
	if not picker:
		picker = EditorFileDialog.new()
		picker.file_mode = EditorFileDialog.FILE_MODE_OPEN_FILE
		picker.access = EditorFileDialog.ACCESS_FILESYSTEM
		picker.title = "Choose the ZIP from Export > Impostor atlas"
		picker.add_filter("*.zip,atlas.json","TreeGen impostor atlas")
		picker.file_selected.connect(create_impostor)
		EditorInterface.get_base_control().add_child(picker)
	picker.popup_file_dialog()

func create_impostor(path: String):
	var maker := preload("impostor.gd").new()
	var saved := maker.save(path)
	if saved.is_empty():
		push_error("TreeGen: "+maker.error)
		return
	EditorInterface.get_resource_filesystem().scan()
	print("TreeGen: created ",saved)

func import_current():
	var bytes = await call_studio("treegen_pack")
	if bytes == null:
		return
	var path := "res://Tree.treegen"
	var i := 1
	while FileAccess.file_exists(path):
		path = "res://Tree%d.treegen" % i
		i += 1
	var file := FileAccess.open(path, FileAccess.WRITE)
	if not file:
		push_error("Cannot write " + path)
		return
	file.store_buffer(bytes)
	file.close()
	EditorInterface.get_resource_filesystem().scan()
