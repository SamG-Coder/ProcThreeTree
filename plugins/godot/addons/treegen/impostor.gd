@tool
extends RefCounted
# Turns an impostor atlas from Studio into a scene with one card of two triangles.

const SHADER := preload("impostor.gdshader")
const VIEWS := {"depth": 0, "nearest": 0, "sphere": 1, "latitude": 2, "ring": 3, "ringBlend": 3, "billboard": 4}

var error := ""

func _fail(message: String):
	error = message
	return null

# Reads Export > Impostor atlas, an LOD bundle with an atlas, or the atlas.json of an extracted one.
func read(path: String) -> Dictionary:
	var files := {}
	if path.get_extension().to_lower()=="json":
		var folder := path.get_base_dir()
		files["atlas.json"] = FileAccess.get_file_as_bytes(path)
		for name in ["colour.rgba","surface.rgba"]:
			files[name] = FileAccess.get_file_as_bytes(folder.path_join(name))
		return files
	var zip := ZIPReader.new()
	if zip.open(path)!=OK: return files
	var names := zip.get_files()
	for name in ["atlas.json","colour.rgba","surface.rgba"]:
		if names.has(name): files[name] = zip.read_file(name)
	zip.close()
	return files

func build(path: String) -> MeshInstance3D:
	error = ""
	var files := read(path)
	for name in ["atlas.json","colour.rgba","surface.rgba"]:
		if not files.has(name) or files[name].is_empty():
			return _fail("%s is missing. Choose the ZIP from Export > Impostor atlas." % name)
	var h = JSON.parse_string(files["atlas.json"].get_string_from_utf8())
	if not h is Dictionary or not h.has_all(["grid","tile","size","radius","center"]) or h.get("version",0)!=1:
		return _fail("atlas.json is not an impostor atlas of TreeGen Studio.")
	var size := int(h.size)
	var system: String = h.get("system","depth")
	if size<32 or size>16384 or size!=int(h.grid)*int(h.tile) or not VIEWS.has(system) or not h.center is Array or h.center.size()!=3 or float(h.radius)<=0.:
		return _fail("atlas.json has settings that this add-on does not know.")
	var material := ShaderMaterial.new()
	material.shader = SHADER
	for map in [["pigment","colour.rgba"],["details","surface.rgba"]]:
		if files[map[1]].size()!=size*size*4: return _fail("%s has the wrong size." % map[1])
		var image := Image.create_from_data(size,size,false,Image.FORMAT_RGBA8,files[map[1]])
		material.set_shader_parameter(map[0],ImageTexture.create_from_image(image))
	var s: Dictionary = h.settings if h.get("settings") is Dictionary else {}
	var recipe: Dictionary = h.recipe if h.get("recipe") is Dictionary else {}
	var center := Vector3(h.center[0],h.center[1],h.center[2])
	var radius := float(h.radius)
	var graph = recipe.get("shader")
	var values := {
		"center": center, "radius": radius, "grid": float(h.grid), "tile": float(h.tile), "views": VIEWS[system],
		"nearest": system in ["nearest","ring","billboard"] or (VIEWS[system]<3 and s.get("blend")=="nearest"),
		"parallax": s.get("parallax","single")!="none", "parallax_scale": s.get("parallaxScale",1.),
		"yaw": deg_to_rad(s.get("yaw",0.)), "pitch": deg_to_rad(s.get("pitch",0.)), "cutoff": s.get("cutoff",.39),
		"brightness": s.get("brightness",1.), "saturation": s.get("saturation",1.), "backlight": s.get("backlight",0.),
		"roughness_bias": s.get("roughnessBias",0.),
		"unlit": graph is Dictionary and graph.get("output") is Dictionary and graph.output.get("unlit",false)==true,
	}
	for key in values: material.set_shader_parameter(key,values[key])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-1,-1,0),Vector3(1,-1,0),Vector3(1,1,0),Vector3(-1,1,0)])
	arrays[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK,Vector3.BACK,Vector3.BACK,Vector3.BACK])
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0,2,1,0,3,2])
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	mesh.surface_set_material(0,material)
	# The shader turns the card, so its bounds are those of the tree.
	mesh.custom_aabb = AABB(center-Vector3.ONE*radius*1.1,Vector3.ONE*radius*2.2)
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.custom_aabb = mesh.custom_aabb
	node.name = (str(recipe.get("species","Tree"))+" impostor").validate_node_name()
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	node.set_meta("recipe",recipe)
	return node

# Saves the card with its textures as one scene and returns the path.
func save(path: String, folder := "res://") -> String:
	var node := build(path)
	if not node: return ""
	var base := folder.path_join(str(node.name).to_snake_case().validate_filename())
	var target := base+".scn"
	var i := 1
	while FileAccess.file_exists(target):
		target = "%s_%d.scn" % [base,i]
		i += 1
	var scene := PackedScene.new()
	var result := scene.pack(node)
	node.free()
	if result==OK: result = ResourceSaver.save(scene,target,ResourceSaver.FLAG_COMPRESS)
	if result!=OK:
		error = "Cannot write "+target
		return ""
	return target
