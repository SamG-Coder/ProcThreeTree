extends Node3D

@export var tree_height: float
@export var thresholds: PackedFloat32Array
@export var wind_area: Area3D
@export var studio_wind: Vector2
## A scene made with Create TreeGen impostor from atlas. It replaces the tree far away.
@export var impostor: Node3D
## Height of the tree on the screen, as a share of the view, below which the impostor shows.
@export_range(0.005,0.5,0.005) var impostor_below := 0.06
var current := 0
var last_flow := Vector2(INF,INF)

func _process(_delta):
	var camera := get_viewport().get_camera_3d()
	if camera:
		var height := tree_height * global_basis.y.length()
		var center := global_position + global_basis.y * tree_height * .5
		var depth := maxf(.001, -camera.to_local(center).z) if camera.projection != Camera3D.PROJECTION_ORTHOGONAL else 1.0
		var fraction := height * camera.get_camera_projection().y.y * .5 / depth
		var index := 0
		while index < thresholds.size() and fraction < thresholds[index]:
			index += 1
		if index != current:
			get_child(current).visible = false
			current = index
			get_child(current).visible = true
		if is_instance_valid(impostor):
			# Keep a little distance between both switches, so the tree does not flicker.
			var far := fraction < impostor_below*(1.08 if impostor.visible else 1.)
			impostor.visible = far
			get_child(current).visible = not far
	var flow := studio_wind
	if is_instance_valid(wind_area):
		var source := wind_area.get_node_or_null(wind_area.wind_source_path) as Node3D
		if not source:
			source = wind_area
		var dir := -source.global_basis.z.normalized()
		var dist := global_position.distance_to(source.global_position)
		flow = Vector2(dir.x, dir.z) * wind_area.wind_force_magnitude / pow(maxf(1.,dist), wind_area.wind_attenuation_factor)
	if flow != last_flow:
		last_flow = flow
		for i in range(thresholds.size()+1):
			for part in get_child(i).get_children():
				part.set_instance_shader_parameter("flow",flow)
