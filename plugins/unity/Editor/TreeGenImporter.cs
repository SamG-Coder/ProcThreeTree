using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEditor;
using UnityEditor.AssetImporters;

namespace TreeGen
{
    public enum TreeGenShader
    {
        [InspectorName("From file")] FromFile,
        [InspectorName("Standard (Built-in, URP, HDRP)")] Standard,
        [InspectorName("Shader Graph (URP)")] ShaderGraph
    }

    [ScriptedImporter(9, "treegen")]
    public sealed class TreeGenImporter : ScriptedImporter
    {
        [Tooltip("From file uses the choice made in TreeGen Studio.")]
        public TreeGenShader shader = TreeGenShader.FromFile;
        [Tooltip("Screen height in percent at which each level hands over to the next. Empty uses the file.")]
        public float[] switches = Array.Empty<float>();

#pragma warning disable 0649
        [Serializable] class Header
        {
            public float height;
            public UnityOptions unity;
            public Wind wind;
            public Recipe recipe;
            public Surface[] materials;
            public Capsule[] capsules;
            public Level[] levels;
        }
        [Serializable] class UnityOptions { public string shader; }
        [Serializable] class Recipe { public string underside; public float undersideMix,transmission; public Style shader; }
        [Serializable] class Style { public GraphOutput output; }
        [Serializable] class GraphOutput { public bool unlit; }
        [Serializable] class Wind { public float strength, speed, direction, flutter, flutterHz; public bool rigid; }
        [Serializable] class Surface { public string name; public float opacity; public Map[] maps; }
        [Serializable] class Map { public int width, height; }
        [Serializable] class Capsule { public string part; public float[] start,end; public float radius; }
        [Serializable] class Level { public float below; public Part[] parts; }
        [Serializable] class Part { public string name; public int n, i; }
#pragma warning restore 0649
        static void Check(bool condition)
        {
            if (!condition) throw new InvalidDataException("Invalid TreeGen stream");
        }
        static Vector3 Point(float[] a) => new Vector3(a[0],a[1],-a[2]);
        static Vector3 Vector(BinaryReader r) => new Vector3(r.ReadSingle(),r.ReadSingle(),-r.ReadSingle());

        static Mesh ReadMesh(BinaryReader r, Part p)
        {
            int n = p.n;
            Check(n >= 3 && n <= 4000000 && p.i >= 3 && p.i <= 18000000 && p.i%3 == 0 &&
                r.BaseStream.Length-r.BaseStream.Position >= n*48L+p.i*4L);
            var pos = new Vector3[n];
            var normals = new Vector3[n];
            var colors = new Color[n];
            var uv = new Vector2[n];
            var wind = new List<Vector4>(n);
            var faces = new int[p.i];
            for (int j=0; j<n; j++) pos[j]=Vector(r);
            for (int j=0; j<n; j++) normals[j]=Vector(r);
            for (int j=0; j<n; j++) colors[j]=new Color(r.ReadSingle(),r.ReadSingle(),r.ReadSingle());
            for (int j=0; j<n; j++) uv[j]=new Vector2(r.ReadSingle(),r.ReadSingle());
            for (int j=0; j<n; j++)
                wind.Add(new Vector4(r.ReadByte(),r.ReadByte(),r.ReadByte(),r.ReadByte())/255f);
            for (int j=0; j<p.i; j+=3)
            {
                faces[j]=r.ReadInt32(); faces[j+2]=r.ReadInt32(); faces[j+1]=r.ReadInt32();
                for(int k=0;k<3;k++) Check((uint)faces[j+k] < n);
            }
            var mesh = new Mesh { indexFormat=n>=65535 ? IndexFormat.UInt32 : IndexFormat.UInt16 };
            mesh.vertices=pos; mesh.normals=normals; mesh.colors=colors; mesh.uv=uv;
            mesh.SetUVs(2,wind);
            // HDRP's AttributesMesh reads only two components per TEXCOORD.
            mesh.SetUVs(3,wind.ConvertAll(w => new Vector2(w.z,w.w)));
            mesh.triangles=faces;
            mesh.RecalculateTangents();
            Bounds b=mesh.bounds;
            b.Expand(1.3f);
            mesh.bounds=b;
            return mesh;
        }

        static string ShaderPath => AssetDatabase.GUIDToAssetPath("8e62ae989a10843459048f5743085e42");
        static string GraphPath => AssetDatabase.GUIDToAssetPath("2e4bb88f2be0594987d8aa0ecbb0eb71");
        static string[] GatherDependenciesFromSourceFile(string path) => new[] { ShaderPath, GraphPath };

        // Trees with the Shader Graph import again when the project changes its render pipeline.
        const string PipelineKey = "TreeGen/RenderPipeline";
        static bool Universal => GraphicsSettings.currentRenderPipeline &&
            GraphicsSettings.currentRenderPipeline.GetType().Name=="UniversalRenderPipelineAsset";
        [InitializeOnLoadMethod]
        static void WatchPipeline()
        {
            bool known = Universal;
            void Tell(bool universal) => AssetDatabase.RegisterCustomDependency(PipelineKey,Hash128.Compute(universal ? 1 : 0));
            Tell(known);
            EditorApplication.update += () =>
            {
                if (Universal==known || EditorApplication.isPlayingOrWillChangePlaymode) return;
                known = Universal;
                Tell(known);
                AssetDatabase.Refresh();
            };
        }

        Shader FindShader(AssetImportContext ctx, Header h)
        {
            bool graph = shader==TreeGenShader.ShaderGraph || (shader==TreeGenShader.FromFile && h.unity?.shader=="graph");
            if (graph)
            {
                ctx.DependsOnCustomDependency(PipelineKey);
                if (!string.IsNullOrEmpty(GraphPath)) ctx.DependsOnArtifact(GraphPath);
                var found = Universal ? AssetDatabase.LoadAssetAtPath<Shader>(GraphPath) : null;
                if (found) return found;
                ctx.LogImportWarning("The TreeGen Shader Graph needs the Universal Render Pipeline. This tree uses the standard TreeGen shader instead.");
            }
            var standard = AssetDatabase.LoadAssetAtPath<Shader>(ShaderPath);
            if (!standard) throw new InvalidOperationException("Missing TreeGen/Foliage shader at "+ShaderPath);
            return standard;
        }

        public override void OnImportAsset(AssetImportContext ctx)
        {
            using var r = new BinaryReader(File.OpenRead(ctx.assetPath));
            Check(r.ReadUInt32()==0x31454754);
            int size=r.ReadInt32();
            Check(size>0 && size<=1048576);
            string json = Encoding.UTF8.GetString(r.ReadBytes(size));
            var h=JsonUtility.FromJson<Header>(json);
            Check(h.height>0 && h.materials.Length>=1 && h.materials.Length<=3 &&
                h.levels.Length>=1 && h.levels.Length<=6 && h.capsules.Length<=64);
            var root=new GameObject(Path.GetFileNameWithoutExtension(ctx.assetPath));
            ctx.AddObjectToAsset("root",root);
            ctx.SetMainObject(root);
            ctx.AddObjectToAsset("settings",new TextAsset(json){name="TreeGen settings"});
            var materials=new Dictionary<string, Material>();
            var foliage=FindShader(ctx,h);
            foreach (var s in h.materials)
            {
                Check((s.name=="leaf" || s.name=="bark" || s.name=="cut") && s.maps.Length==3);
                var mat=new Material(foliage){name=s.name,enableInstancing=true,doubleSidedGI=true};
                int channel=0;
                foreach (string slot in new[]{"_MainTex","_NormalMap","_ORM"})
                {
                    var m=s.maps[channel];
                    Check(m.width>0 && m.width<=4096 && m.height>0 && m.height<=4096);
                    var tex=new Texture2D(m.width,m.height,TextureFormat.RGBA32,true,channel!=0)
                        { name=s.name+slot, filterMode=FilterMode.Trilinear, anisoLevel=4 };
                    tex.SetPixelData(r.ReadBytes(checked(m.width*m.height*4)),0);
                    tex.Apply(true,true);
                    ctx.AddObjectToAsset(tex.name,tex);
                    mat.SetTexture(slot,tex);
                    channel++;
                }
                mat.SetFloat("_Leaf",s.name=="leaf" ? 1 : 0);
                mat.SetFloat("_Opacity",s.opacity);
                if (ColorUtility.TryParseHtmlString(h.recipe.underside, out Color underside))
                {
                    var c=underside.linear;
                    mat.SetVector("_Underside",new Vector4(c.r,c.g,c.b,h.recipe.undersideMix));
                }
                mat.SetFloat("_Transmission",h.recipe.transmission);
                mat.SetFloat("_GraphUnlit",h.recipe.shader?.output?.unlit==true ? 1f : 0f);
                var w=h.wind;
                mat.SetVector("_Motion",new Vector4(w.rigid ? 0 : w.strength, w.speed,w.flutter,w.flutterHz));
                var a=w.direction*Mathf.Deg2Rad;
                mat.SetVector("_Shape",new Vector4(h.height,Mathf.Cos(a),-Mathf.Sin(a),0));
                ctx.AddObjectToAsset(s.name,mat);
                materials.Add(s.name,mat);
            }
            var lods = new LOD[h.levels.Length];
            for(int k=0;k<lods.Length;k++)
            {
                var parts=h.levels[k].parts;
                Check(parts.Length>=1 && parts.Length<=3);
                var renderers=new Renderer[parts.Length];
                for(int j=0;j<parts.Length;j++)
                {
                    var part=parts[j];
                    var mesh=ReadMesh(r,part);
                    mesh.name=part.name+"_LOD"+k;
                    ctx.AddObjectToAsset(mesh.name,mesh);
                    var child=new GameObject(mesh.name);
                    child.transform.SetParent(root.transform,false);
                    child.AddComponent<MeshFilter>().sharedMesh=mesh;
                    var draw=child.AddComponent<MeshRenderer>();
                    draw.sharedMaterial=materials[part.name];
                    draw.shadowCastingMode=ShadowCastingMode.TwoSided;
                    renderers[j]=draw;
                }
                lods[k]=new LOD(k+1<lods.Length ? h.levels[k+1].below : 0,renderers);
            }
            // Unity refuses levels that are not in falling order.
            for(int k=0;k+1<lods.Length && k<switches.Length;k++)
                lods[k].screenRelativeTransitionHeight=
                    Mathf.Min(Mathf.Clamp(switches[k],.1f,100)/100,k>0 ? lods[k-1].screenRelativeTransitionHeight*.99f : 1);
            for(int k=1;k+1<lods.Length;k++)
                lods[k].screenRelativeTransitionHeight=
                    Mathf.Min(lods[k].screenRelativeTransitionHeight,lods[k-1].screenRelativeTransitionHeight*.99f);
            Check(r.BaseStream.Position==r.BaseStream.Length);
            var group=root.AddComponent<LODGroup>();
            group.SetLODs(lods);
            group.RecalculateBounds();
            foreach (var c in h.capsules)
            {
                var a=Point(c.start); var b=Point(c.end);
                var go=new GameObject(c.part+" collider");
                go.transform.SetParent(root.transform,false);
                go.transform.localPosition=(a+b)*.5f;
                go.transform.localRotation=Quaternion.FromToRotation(Vector3.up,b-a);
                var capsule=go.AddComponent<CapsuleCollider>();
                capsule.radius=c.radius;
                capsule.height=(a-b).magnitude+2*c.radius;
            }
        }
    }
}
