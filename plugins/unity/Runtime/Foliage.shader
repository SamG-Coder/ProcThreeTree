Shader "TreeGen/Foliage"
{
    Properties
    {
        _MainTex ("Albedo", 2D) = "white" {}
        _NormalMap ("Tangent normals", 2D) = "bump" {}
        _ORM ("Occlusion, roughness, metallic", 2D) = "white" {}
        _Motion ("Strength, speed, flutter, Hz", Vector) = (.78,1,1,0)
        _Shape ("Height, direction XZ", Vector) = (10,1,0,0)
        _Leaf ("Leaf cutout", Float) = 0
        _Opacity ("Coverage", Range(0,1)) = 1
        _Underside ("Linear underside RGB and mix", Vector) = (1,1,1,0)
        _Transmission ("Leaf transmission", Float) = 1
        _GraphUnlit ("Use baked lighting", Float) = 0
        [HideInInspector] _Cutoff ("Alpha cutoff", Float) = .43
    }
    SubShader
    {
        PackageRequirements { "com.unity.render-pipelines.high-definition": "17.0" }
        Tags { "RenderPipeline"="HDRenderPipeline" "Queue"="AlphaTest" "RenderType"="HDLitShader" }
        Cull Off
        Pass
        {
            Name "ForwardOnly"
            Tags { "LightMode"="ForwardOnly" }
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma instancing_options renderinglayer
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile_fragment PUNCTUAL_SHADOW_LOW PUNCTUAL_SHADOW_MEDIUM PUNCTUAL_SHADOW_HIGH
            #pragma multi_compile_fragment DIRECTIONAL_SHADOW_LOW DIRECTIONAL_SHADOW_MEDIUM DIRECTIONAL_SHADOW_HIGH
            #pragma multi_compile_fragment AREA_SHADOW_MEDIUM AREA_SHADOW_HIGH
            #pragma multi_compile_fragment USE_FPTL_LIGHTLIST USE_CLUSTERED_LIGHTLIST
            #define SHADERPASS SHADERPASS_FORWARD
            #include "TreeGenHDRP.hlsl"
            ENDHLSL
        }
        Pass
        {
            Name "DepthForwardOnly"
            Tags { "LightMode"="DepthForwardOnly" }
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma instancing_options renderinglayer
            #pragma vertex Vert
            #pragma fragment Frag
            #pragma multi_compile _ WRITE_NORMAL_BUFFER
            #define SHADERPASS SHADERPASS_DEPTH_ONLY
            #include "TreeGenHDRP.hlsl"
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma instancing_options renderinglayer
            #pragma vertex Vert
            #pragma fragment Frag
            #define SHADERPASS SHADERPASS_SHADOWS
            #include "TreeGenHDRP.hlsl"
            ENDHLSL
        }
    }
    SubShader
    {
        PackageRequirements { "com.unity.render-pipelines.universal": "17.0" }
        Tags { "RenderPipeline"="UniversalPipeline" "Queue"="AlphaTest" "RenderType"="TransparentCutout" "AlwaysRenderMotionVectors"="true" }
        Cull Off
        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode"="UniversalForwardOnly" }
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma multi_compile_fog
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE _MAIN_LIGHT_SHADOWS_SCREEN
            #pragma multi_compile_fragment _ _SHADOWS_SOFT
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _SCREEN_SPACE_IRRADIANCE
            #pragma vertex TreeVertex
            #pragma fragment Lit
            half4 Lit(Varying i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                half4 base = SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,i.uv);
                TreeGenCoverage(base.a,i.clipPos.xy);
                half3 orm = SAMPLE_TEXTURE2D(_ORM,sampler_ORM,i.uv).rgb;
                half side = IS_FRONT_VFACE(face, 1., -1.);
                half3 pigment = TreeGenPigment(base.rgb,i.tint,side);
                if (_GraphUnlit>.5) return half4(pigment,1);
                SurfaceData s = (SurfaceData)0;
                s.albedo = pigment;
                s.normalTS = half3(0,0,1);
                s.occlusion = orm.r;
                s.smoothness = 1-orm.g;
                s.metallic = orm.b;
                s.emission = TreeGenGlow(pigment);
                s.alpha = 1;
                InputData data = (InputData)0;
                data.positionWS = i.positionWS;
                data.positionCS = i.clipPos;
                data.viewDirectionWS = GetWorldSpaceNormalizeViewDir(i.positionWS);
                data.normalWS = NormalWS(i,side);
                // Surface Cache GI. Tested from Unity 6000.6 on.
                #if defined(_SCREEN_SPACE_IRRADIANCE) && UNITY_VERSION >= 60000600
                data.bakedGI = SampleScreenSpaceGI(i.clipPos.xy);
                #else
                data.bakedGI = SampleSH(data.normalWS);
                #endif
                data.shadowCoord = TransformWorldToShadowCoord(i.positionWS);
                data.shadowMask = 1;
                data.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(i.clipPos);
                half4 color = UniversalFragmentPBR(data,s);
                color.rgb = MixFog(color.rgb, ComputeFogFactor(TransformWorldToHClip(i.positionWS).z));
                return color;
            }
            ENDHLSL
        }
        Pass
        {
            Name "DepthOnly"
            Tags { "LightMode"="DepthOnly" }
            ColorMask 0
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #pragma multi_compile_instancing
            #pragma vertex TreeVertex
            #pragma fragment Depth
            ENDHLSL
        }
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode"="ShadowCaster" }
            ColorMask 0
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #pragma multi_compile_instancing
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            #pragma vertex ShadowVertex
            #pragma fragment Depth
            float3 _LightDirection, _LightPosition;
            Varying ShadowVertex(Vertex v)
            {
                Varying o = TreeVertex(v);
                float3 l = _LightDirection;
                #if _CASTING_PUNCTUAL_LIGHT_SHADOW
                l = normalize(_LightPosition-o.positionWS);
                #endif
                o.clipPos = TransformWorldToHClip(ApplyShadowBias(o.positionWS,o.normalWS,l));
                return o;
            }
            ENDHLSL
        }
        // Screen space effects and Surface Cache GI read normals, motion and a material's colour.
        Pass
        {
            Name "DepthNormals"
            Tags { "LightMode"="DepthNormalsOnly" }
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma multi_compile_fragment _ _GBUFFER_NORMALS_OCT
            #pragma vertex TreeVertex
            #pragma fragment Normals
            half4 Normals(Varying i, FRONT_FACE_TYPE face : FRONT_FACE_SEMANTIC) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                TreeGenCoverage(SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,i.uv).a,i.clipPos.xy);
                float3 n = NormalWS(i,IS_FRONT_VFACE(face, 1., -1.));
                #if defined(_GBUFFER_NORMALS_OCT)
                return half4(PackFloat2To888(saturate(PackNormalOctQuadEncode(n)*.5+.5)),0);
                #else
                return half4(n,0);
                #endif
            }
            ENDHLSL
        }
        Pass
        {
            Name "MotionVectors"
            Tags { "LightMode"="MotionVectors" }
            ColorMask RG
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/MotionVectorsCommon.hlsl"
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma vertex Vert
            #pragma fragment Motion
            struct Moving
            {
                float4 clipPos : SV_POSITION;
                float2 uv : TEXCOORD0;
                float4 now : TEXCOORD1;
                float4 before : TEXCOORD2;
                UNITY_VERTEX_OUTPUT_STEREO
            };
            Moving Vert(Vertex v)
            {
                Varying i = TreeVertex(v);
                Moving o = (Moving)0;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
                o.clipPos = i.clipPos;
                o.uv = i.uv;
                o.now = mul(_NonJitteredViewProjMatrix,float4(i.positionWS,1));
                float4x4 m = UNITY_PREV_MATRIX_M;
                float3 last = mul(m,float4(v.positionOS,1)).xyz;
                last += TreeGenWindAt(last,i.normalWS,v.positionOS.y,v.wind,m._m03_m23,_LastTimeParameters.x);
                o.before = mul(_PrevViewProjMatrix,float4(last,1));
                return o;
            }
            float4 Motion(Moving i) : SV_Target
            {
                UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i);
                TreeGenCoverage(SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,i.uv).a,i.clipPos.xy);
                return float4(CalcNdcMotionVectorFromCsPositions(i.now,i.before),0,0);
            }
            ENDHLSL
        }
        Pass
        {
            Name "Meta"
            Tags { "LightMode"="Meta" }
            HLSLPROGRAM
            #include "TreeGenURP.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/MetaInput.hlsl"
            #pragma shader_feature EDITOR_VISUALIZATION
            #pragma vertex Flat
            #pragma fragment Bounce
            struct Chart { float4 positionOS : POSITION; float2 uv0 : TEXCOORD0; float2 uv1 : TEXCOORD1; float2 uv2 : TEXCOORD2; };
            struct Texel
            {
                float4 clipPos : SV_POSITION;
                float2 uv : TEXCOORD0;
                #ifdef EDITOR_VISUALIZATION
                float2 VizUV : TEXCOORD1;
                float4 LightCoord : TEXCOORD2;
                #endif
            };
            Texel Flat(Chart v)
            {
                Texel o = (Texel)0;
                o.clipPos = UnityMetaVertexPosition(v.positionOS.xyz,v.uv1,v.uv2);
                o.uv = v.uv0;
                #ifdef EDITOR_VISUALIZATION
                UnityEditorVizData(v.positionOS.xyz,v.uv0,v.uv1,v.uv2,o.VizUV,o.LightCoord);
                #endif
                return o;
            }
            half4 Bounce(Texel i) : SV_Target
            {
                half3 colour = TreeGenPigment(SAMPLE_TEXTURE2D(_MainTex,sampler_MainTex,i.uv).rgb,1,1);
                MetaInput m = (MetaInput)0;
                m.Albedo = _GraphUnlit>.5 ? 0 : colour;
                m.Emission = _GraphUnlit>.5 ? colour : TreeGenGlow(colour);
                #ifdef EDITOR_VISUALIZATION
                m.VizUV = i.VizUV;
                m.LightCoord = i.LightCoord;
                #endif
                return UnityMetaFragment(m);
            }
            ENDHLSL
        }
    }
    SubShader
    {
        Tags { "Queue"="AlphaTest" "RenderType"="TransparentCutout" "DisableBatching"="True" }
        Cull Off
        CGPROGRAM
        #pragma target 3.5
        #pragma surface surf StandardSpecular fullforwardshadows addshadow vertex:vert
        #pragma multi_compile_instancing
        sampler2D _MainTex, _NormalMap, _ORM;
        float4 _Motion, _Shape;
        float _Leaf, _Opacity, _Transmission, _GraphUnlit;
        float4 _Underside;
        #include "TreeGenWind.hlsl"

        struct Input
        {
            float2 uv_MainTex;
            float4 color : COLOR;
            float facing : VFACE;
            float4 screenPos;
        };
        void vert(inout appdata_full v)
        {
            float3 pos=mul(unity_ObjectToWorld,v.vertex).xyz;
            float3 d=TreeGenWind(pos,UnityObjectToWorldNormal(v.normal),v.vertex.y,v.texcoord2,unity_ObjectToWorld._m03_m23);
            v.vertex.xyz+=mul((float3x3)unity_WorldToObject,d);
        }
        void surf(Input IN, inout SurfaceOutputStandardSpecular o)
        {
            half4 base=tex2D(_MainTex,IN.uv_MainTex);
            TreeGenCoverage(base.a,IN.screenPos.xy/IN.screenPos.w*_ScreenParams.xy);
            half3 orm=tex2D(_ORM,IN.uv_MainTex).rgb;
            // TreeGen stores *linear* tint, including in gamma projects.
            half3 pigment=base.rgb;
            #ifdef UNITY_COLORSPACE_GAMMA
                pigment=GammaToLinearSpace(pigment);
            #endif
            if (_GraphUnlit<.5 && _Leaf>.5 && IN.facing<0)
                pigment=lerp(pigment,_Underside.rgb*sqrt(dot(pigment,half3(.2126,.7152,.0722))),_Underside.w);
            pigment*=IN.color.rgb;
            o.Albedo=pigment;
            #ifdef UNITY_COLORSPACE_GAMMA
                o.Albedo=LinearToGammaSpace(pigment);
            #endif
            o.Normal=normalize(tex2D(_NormalMap,IN.uv_MainTex).xyz*2-1);
            o.Normal.z*=IN.facing<0 ? -1 : 1;
            o.Occlusion=orm.r;
            o.Smoothness=1-orm.g;
            o.Specular=lerp(half3(.04,.04,.04),o.Albedo,orm.b);
            o.Emission=o.Albedo*_Leaf*_Transmission*.075;
            if (_GraphUnlit>.5) {
                o.Emission=o.Albedo;
                o.Albedo=0;
                o.Specular=0;
                o.Smoothness=0;
                o.Occlusion=0;
            }
            o.Alpha=1;
        }
        ENDCG
    }
    FallBack Off
}
