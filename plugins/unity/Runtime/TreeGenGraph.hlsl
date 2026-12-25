#ifndef TREEGEN_GRAPH_INCLUDED
#define TREEGEN_GRAPH_INCLUDED
// Custom Functions of FoliageGraph.shadergraph. The properties come from the graph's blackboard.
#include "TreeGenSurface.hlsl"

void TreeGenSway_float(float3 Position, float3 Normal, float4 Weights, float Time, out float3 Out)
{
    float3 world = TransformObjectToWorld(Position);
    world += TreeGenWindAt(world,TransformObjectToWorldNormal(Normal),Position.y,Weights,GetObjectToWorldMatrix()._m03_m23,Time);
    Out = TransformWorldToObject(world);
}
void TreeGenColour_float(float3 Texture, float3 Tint, bool Front, out float3 Out)
{
    Out = TreeGenPigment(Texture,Tint,Front ? 1 : -1);
}
void TreeGenNormal_float(float3 Texture, bool Front, out float3 Out)
{
    Out = TreeGenNormalTS(Texture,Front ? 1 : -1);
}
void TreeGenOpacity_float(float Alpha, float4 Pixel, out float Out)
{
    // Same cutout and dither as Foliage.shader. The graph clips what falls below its threshold.
    Out = _Leaf<.5 ? 1 : _Opacity-TreeGenDither(Pixel.xy)<.00001 ? 0 : Alpha;
}
void TreeGenShading_float(float3 Colour, float3 ORM, out float3 Base, out float Metallic, out float Smoothness, out float Occlusion, out float3 Emission)
{
    Base = Colour;
    Occlusion = ORM.r;
    Smoothness = 1-ORM.g;
    Metallic = ORM.b;
    Emission = TreeGenGlow(Colour);
    if (_GraphUnlit>.5)
    {
        // Black metal reflects nothing, so only the baked colour remains.
        Emission = Colour;
        Base = 0;
        Occlusion = 0;
        Smoothness = 0;
        Metallic = 1;
    }
}
#endif
