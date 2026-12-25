#if TREEGEN_URP && SURFACE_CACHE
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using TreeGen;
using Object=UnityEngine.Object;

// Surface Cache GI on both URP shaders. Run after TreeGenURP.Setup with SURFACE_CACHE defined.
public static class TreeGenSCGI
{
    static void Require(bool ok,string problem) { if (!ok) throw new Exception(problem); }
    const int Size=512;
    static Color[] Read(Camera camera,string name)
    {
        RenderTexture.active=camera.targetTexture;
        var image=new Texture2D(Size,Size,TextureFormat.RGBAFloat,false);
        image.ReadPixels(new Rect(0,0,Size,Size),0,0);
        image.Apply();
        var shot=new Texture2D(Size,Size,TextureFormat.RGB24,false);
        shot.SetPixels(image.GetPixels().Select(c=>c.gamma).ToArray());
        File.WriteAllBytes(name+".png",shot.EncodeToPNG());
        return image.GetPixels();
    }
    static GameObject Box(string name,Vector3 at,Vector3 size,Color colour)
    {
        var box=GameObject.CreatePrimitive(PrimitiveType.Cube);
        box.name=name;
        box.transform.position=at;
        box.transform.localScale=size;
        box.GetComponent<Renderer>().sharedMaterial=new Material(Shader.Find("Universal Render Pipeline/Lit")){color=colour};
        return box;
    }
    public static void Run()
    {
        ShaderUtil.allowAsyncCompilation=false;
        PlayerSettings.SetStaticBatchingForPlatform(EditorUserBuildSettings.activeBuildTarget,false);
        string problems="";
        Application.logMessageReceived+=(text,_,type)=>{
            if (type!=LogType.Log && type!=LogType.Warning && text.Contains("Surface Cache")) problems+=text+"\n";
        };
        var data=AssetDatabase.LoadAssetAtPath<UniversalRendererData>("Assets/TreeRenderer.asset");
        var feature=data.rendererFeatures.OfType<SurfaceCacheGIRendererFeature>().FirstOrDefault();
        if (!feature)
        {
            feature=ScriptableObject.CreateInstance<SurfaceCacheGIRendererFeature>();
            feature.name="Surface Cache GI";
            AssetDatabase.AddObjectToAsset(feature,data);
            data.rendererFeatures.Add(feature);
            data.SetDirty();
            AssetDatabase.SaveAssets();
        }
        RenderSettings.ambientMode=AmbientMode.Flat;
        RenderSettings.ambientLight=Color.black;
        RenderSettings.reflectionIntensity=0;
        RenderSettings.skybox=null;
        // The sun lights a red floor. Only bounced light reaches the underside of the crown.
        Box("Floor",new Vector3(0,-.5f,0),new Vector3(60,1,60),new Color(.9f,.08f,.05f));
        var light=new GameObject("Sun").AddComponent<Light>();
        light.type=LightType.Directional;
        light.transform.rotation=Quaternion.Euler(50,150,0);
        light.intensity=3;
        light.shadows=LightShadows.Soft;
        var camera=new GameObject("Camera").AddComponent<Camera>();
        camera.transform.position=new Vector3(0,1.6f,-12);
        camera.transform.LookAt(new Vector3(0,4.5f,0));
        camera.clearFlags=CameraClearFlags.SolidColor;
        camera.backgroundColor=Color.blue;
        camera.targetTexture=new RenderTexture(Size,Size,24,RenderTextureFormat.ARGBFloat,RenderTextureReadWrite.Linear);
        float Bounce(TreeGenShader kind)
        {
            var importer=(TreeGenImporter)AssetImporter.GetAtPath("Assets/Oak.treegen");
            importer.shader=kind;
            EditorUtility.SetDirty(importer);
            importer.SaveAndReimport();
            var go=Object.Instantiate(AssetDatabase.LoadAssetAtPath<GameObject>("Assets/Oak.treegen"));
            go.GetComponent<LODGroup>().ForceLOD(0);
            var used=go.GetComponentsInChildren<MeshRenderer>()[0].sharedMaterial.shader;
            Require((used.name=="TreeGen/Foliage")==(kind==TreeGenShader.Standard),"Shader "+used.name);
            Color[] Frame(bool on,string name)
            {
                feature.SetActive(on);
                data.SetDirty();
                for (int i=0;i<(on ? 90 : 3);i++) camera.Render();
                return Read(camera,"scgi"+kind+name);
            }
            var off=Frame(false,"Off");
            var on=Frame(true,"On");
            foreach (var m in ShaderUtil.GetShaderMessages(used)) Debug.Log("TreeGen shader "+m.severity+" "+m.message+" "+m.file+" "+m.line);
            Require(!ShaderUtil.ShaderHasError(used),"Shader errors");
            // Tree pixels in shade: not the blue sky and not the red floor.
            var shade=Enumerable.Range(0,off.Length).Where(i=>i>Size*Size/3 && off[i].b<.5f && off[i].g<.05f && off[i].r<.05f).ToArray();
            float dark=shade.Average(i=>off[i].r), lit=shade.Average(i=>on[i].r), green=shade.Average(i=>on[i].g);
            Debug.Log($"TreeGen SCGI {kind}: {shade.Length} shaded pixels, red {dark:F4} -> {lit:F4}, green {green:F4}");
            Require(shade.Length>4000 && lit>dark+.004f,"No bounced light with "+kind);
            Object.DestroyImmediate(go);
            return lit-dark;
        }
        float standard=Bounce(TreeGenShader.Standard), graph=Bounce(TreeGenShader.ShaderGraph);
        Require(problems=="",problems);
        Require(Mathf.Abs(standard/graph-1)<.25f,"The two shaders differ: "+standard+" and "+graph);
        Debug.Log("TREEGEN PASS Unity SCGI "+standard+" "+graph);
    }
}
#endif
