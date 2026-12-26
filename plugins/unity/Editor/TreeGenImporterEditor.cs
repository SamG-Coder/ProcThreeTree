using System;
using UnityEngine;
using UnityEditor;
using UnityEditor.AssetImporters;

namespace TreeGen
{
    // An imported LODGroup is read-only, so its switches are set here and survive a new export.
    [CustomEditor(typeof(TreeGenImporter))]
    [CanEditMultipleObjects]
    public sealed class TreeGenImporterEditor : ScriptedImporterEditor
    {
        SerializedProperty shader, switches;

        public override void OnEnable()
        {
            base.OnEnable();
            shader=serializedObject.FindProperty("shader");
            switches=serializedObject.FindProperty("switches");
        }

        static int Triangles(LOD lod)
        {
            long count=0;
            foreach (var r in lod.renderers)
                if (r && r.TryGetComponent<MeshFilter>(out var filter) && filter.sharedMesh)
                    for (int i=0;i<filter.sharedMesh.subMeshCount;i++) count+=filter.sharedMesh.GetIndexCount(i)/3;
            return (int)count;
        }

        public override void OnInspectorGUI()
        {
            serializedObject.Update();
            EditorGUILayout.PropertyField(shader);
            var root=assetTarget as GameObject;
            var group=targets.Length==1 && root ? root.GetComponent<LODGroup>() : null;
            if (group) Levels(group.GetLODs());
            serializedObject.ApplyModifiedProperties();
            ApplyRevertGUI();
        }

        void Levels(LOD[] lods)
        {
            if (lods.Length<2) return;
            EditorGUILayout.Space();
            EditorGUILayout.LabelField("Levels of detail",EditorStyles.boldLabel);
            bool custom=switches.arraySize>0;
            EditorGUI.BeginChangeCheck();
            custom=EditorGUILayout.Toggle(new GUIContent("Custom switches","Change when each level hands over to the next."),custom);
            if (EditorGUI.EndChangeCheck())
            {
                switches.arraySize=custom ? lods.Length-1 : 0;
                for (int i=0;i<switches.arraySize;i++)
                    switches.GetArrayElementAtIndex(i).floatValue=
                        (float)Math.Round(lods[i].screenRelativeTransitionHeight*100,1);
            }
            for (int i=0;i<lods.Length;i++)
            {
                string label="LOD "+i+"  ("+Triangles(lods[i]).ToString("N0")+" triangles)";
                if (i==lods.Length-1) EditorGUILayout.LabelField(label,"Any distance");
                else if (i<switches.arraySize)
                {
                    var value=switches.GetArrayElementAtIndex(i);
                    float limit=i>0 ? switches.GetArrayElementAtIndex(i-1).floatValue : 100;
                    value.floatValue=Mathf.Min(limit,EditorGUILayout.Slider(label,value.floatValue,.1f,100));
                }
                else EditorGUILayout.LabelField(label,"Until "+(lods[i].screenRelativeTransitionHeight*100).ToString("0.#")+"%");
            }
            EditorGUILayout.HelpBox("A level is used until the tree fills less than this share of the screen height. To change the triangles of a level, set Detail under LODs in TreeGen Studio and export again.",MessageType.None);
        }
    }
}
