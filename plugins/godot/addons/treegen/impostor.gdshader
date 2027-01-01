shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

// Rebuilds a view of the tree from an atlas of captures. Each capture stores pigment,
// normal, depth and roughness, so the tree keeps its shape under any light.
uniform sampler2D pigment : filter_linear, repeat_disable;
uniform sampler2D details : filter_linear, repeat_disable;
uniform vec3 center;
uniform float radius = 1.0;
uniform float grid = 5.0;
uniform float tile = 192.0;
// 0 upper hemisphere, 1 full sphere, 2 latitude rows, 3 ring, 4 one view
uniform int views = 0;
uniform bool nearest;
uniform bool parallax = true;
uniform float parallax_scale = 1.0;
uniform float yaw;
uniform float pitch;
uniform float cutoff = 0.39;
uniform float brightness = 1.0;
uniform float saturation = 1.0;
uniform float backlight = 0.0;
uniform float roughness_bias = 0.0;
uniform bool unlit;

varying vec3 spot;
varying flat vec3 toward;
varying flat vec3 eye;
varying flat float parallel;

mat3 basis(vec3 d) {
	vec3 right = abs(d.y)>.99999 ? vec3(1.,0.,0.) : normalize(cross(vec3(0.,1.,0.),d));
	return mat3(right,cross(d,right),d);
}

vec3 unfold(vec2 p) {
	p = p*2.-1.;
	vec3 n = vec3(p,1.-abs(p.x)-abs(p.y));
	n.xy -= sign(n.xy)*max(0.,-n.z);
	return normalize(n);
}

vec3 turn_y(vec3 d, float angle) {
	float c = cos(angle), s = sin(angle);
	return vec3(d.x*c+d.z*s,d.y,d.z*c-d.x*s);
}

vec3 orbit(float a, float elevation) {
	return vec3(sin(a)*cos(elevation),sin(elevation),cos(a)*cos(elevation));
}

void vertex() {
	// The view matrix belongs to the light in a shadow pass, so the card turns to the light there.
	mat4 to_tree = inverse(MODEL_MATRIX);
	parallel = PROJECTION_MATRIX[3][3];
	eye = parallel>.5 ? normalize((to_tree*vec4(INV_VIEW_MATRIX[2].xyz,0.)).xyz)
		: ((to_tree*vec4(INV_VIEW_MATRIX[3].xyz,1.)).xyz-center)/radius;
	toward = normalize(eye);
	// Perspective shows a little more than half a sphere.
	float zoom = parallel>.5 ? 1. : inversesqrt(max(.5,1.-1./max(1.0001,dot(eye,eye))));
	spot = basis(toward)*vec3(VERTEX.xy*zoom,0.);
	VERTEX = center+radius*spot;
	NORMAL = toward;
}

vec3 capture(vec2 id) {
	if (views==4) return orbit(yaw,pitch);
	if (views==3) return orbit(yaw+TAU*(id.x+grid*id.y)/(grid*grid),pitch);
	if (views==2) return orbit(yaw+TAU*id.x/grid,PI*(id.y/(grid-1.)-.5));
	vec2 k = id/(grid-1.);
	if (views==1) return turn_y(unfold(k).xzy,yaw);
	vec2 h = vec2(k.x+k.y-1.,k.x-k.y);
	return turn_y(normalize(vec3(h.x,max(0.,1.-abs(h.x)-abs(h.y)),h.y)),yaw);
}

vec2 coord(vec2 id, vec2 xy) {
	return (id+clamp(xy*.5+.5,vec2(.5/tile),vec2(1.-.5/tile)))/grid;
}

void tap(vec2 id, float weight, vec3 ray, vec3 spot_at, vec3 to_eye, inout vec4 sum, inout vec3 normal, inout float depth, inout float rough) {
	if (weight<.001) return;
	if (views==2) id.x = mod(id.x,grid);
	vec3 d = views==4 ? to_eye : capture(id);
	mat3 frame = transpose(basis(d));
	vec3 q = frame*spot_at, v = frame*ray;
	vec2 uv = coord(id,q.xy);
	vec4 c = textureLod(pigment,uv,0.), s = textureLod(details,uv,0.);
	float denom = max(.35,v.z);
	if (parallax && !nearest && c.a>.06) {
		vec2 moved = coord(id,q.xy+v.xy*(parallax_scale*(1.-2.*s.b/c.a-q.z)/denom));
		vec4 cc = textureLod(pigment,moved,0.);
		if (cc.a>.05) {
			c = cc;
			s = textureLod(details,moved,0.);
		} else weight *= .72;
	}
	if (c.a<.004) return;
	s /= c.a;
	float w = c.a*weight;
	vec3 n = unfold(s.rg);
	if (views==4) n = basis(to_eye)*transpose(basis(orbit(yaw,pitch)))*n;
	else depth += clamp((1.-2.*s.b-q.z)/denom,-1.,1.)*w;
	normal += n*w;
	// The atlas stores the square root of the colour.
	vec3 colour = c.rgb/c.a;
	sum += vec4(colour*colour,1.)*w;
	rough += s.a*w;
}

vec3 srgb(vec3 c) {
	return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));
}

void fragment() {
	vec3 local = turn_y(toward,-yaw);
	vec3 ray = parallel>.5 ? toward : normalize(eye-spot);
	vec4 sum = vec4(0.);
	vec3 normal = vec3(0.);
	float depth = 0., rough = 0.;
	if (views==4) tap(vec2(0.),1.,ray,spot,toward,sum,normal,depth,rough);
	else if (views==3) {
		float count = grid*grid, index = atan(local.x,local.z+1e-7)*count/TAU;
		float a = nearest ? floor(index+.5) : floor(index), f = nearest ? 0. : fract(index);
		float i = mod(a,count), j = mod(a+1.,count);
		tap(vec2(mod(i,grid),floor(i/grid)),1.-f,ray,spot,toward,sum,normal,depth,rough);
		tap(vec2(mod(j,grid),floor(j/grid)),f,ray,spot,toward,sum,normal,depth,rough);
	} else {
		vec2 p;
		if (views==2) p = vec2(fract(atan(local.x,local.z+1e-7)/TAU)*grid,(asin(clamp(local.y,-1.,1.))/PI+.5)*(grid-1.));
		else if (views==1) {
			vec3 d = local/dot(abs(local),vec3(1.));
			vec2 o = d.xz;
			if (d.y<0.) o = (1.-abs(o.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),o));
			p = clamp(.5+.5*o,0.,1.)*(grid-1.);
		} else {
			vec3 d = vec3(local.x,max(0.,local.y)+.00001,local.z);
			d /= dot(abs(d),vec3(1.));
			p = (.5+.5*vec2(d.x+d.z,d.x-d.z))*(grid-1.);
		}
		if (nearest) tap(floor(p+.5),1.,ray,spot,toward,sum,normal,depth,rough);
		else {
			vec2 a = min(floor(p),vec2(grid-2.));
			if (views==2) a.x = floor(p.x);
			vec2 f = clamp(p-a,0.,1.);
			tap(a,1.-max(f.x,f.y),ray,spot,toward,sum,normal,depth,rough);
			tap(a+(f.x>f.y ? vec2(1.,0.) : vec2(0.,1.)),abs(f.x-f.y),ray,spot,toward,sum,normal,depth,rough);
			tap(a+1.,min(f.x,f.y),ray,spot,toward,sum,normal,depth,rough);
		}
	}
	if (sum.a<max(.004,cutoff)) discard;
	vec4 place = VIEW_MATRIX*MODEL_MATRIX*vec4(center+radius*(spot+ray*depth/sum.a),1.);
	vec4 clip = PROJECTION_MATRIX*place;
#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	DEPTH = clip.z/clip.w*.5+.5;
#else
	DEPTH = clip.z/clip.w;
#endif
	// Receive shadows on the crown itself instead of on the flat card.
	LIGHT_VERTEX = place.xyz;
	NORMAL = normalize(mat3(VIEW_MATRIX)*(MODEL_NORMAL_MATRIX*normal));
	vec3 colour = sum.rgb/sum.a;
	colour = max(vec3(0.),mix(vec3(dot(colour,vec3(.2126,.7152,.0722))),colour,saturation))*brightness;
	if (OUTPUT_IS_SRGB) colour = srgb(colour);
	ALBEDO = unlit ? vec3(0.) : colour;
	EMISSION = unlit ? colour : vec3(0.);
	BACKLIGHT = unlit ? vec3(0.) : colour*max(.25,backlight);
	ROUGHNESS = clamp(rough/sum.a+roughness_bias,.12,1.);
	SPECULAR = unlit ? 0. : .5;
}
