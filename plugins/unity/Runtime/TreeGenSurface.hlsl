#ifndef TREEGEN_SURFACE_INCLUDED
#define TREEGEN_SURFACE_INCLUDED
// Leaf and bark colour for URP. Foliage.shader and FoliageGraph.shadergraph both use it.
#include "TreeGenWind.hlsl"

float3 TreeGenPigment(float3 colour, float3 tint, float side)
{
    // TreeGen stores *linear* tint, including in gamma projects.
    #ifdef UNITY_COLORSPACE_GAMMA
    colour = SRGBToLinear(colour);
    #endif
    if (_GraphUnlit<.5 && _Leaf>.5 && side<0)
        colour = lerp(colour,_Underside.rgb*sqrt(dot(colour,float3(.2126,.7152,.0722))),_Underside.w);
    colour *= tint;
    #ifdef UNITY_COLORSPACE_GAMMA
    colour = LinearToSRGB(colour);
    #endif
    return colour;
}
float3 TreeGenNormalTS(float3 texel, float side)
{
    float3 n = normalize(texel*2-1);
    n.z *= side;
    return n;
}
float3 TreeGenGlow(float3 pigment) { return pigment*_Leaf*_Transmission*.075; }
#endif
