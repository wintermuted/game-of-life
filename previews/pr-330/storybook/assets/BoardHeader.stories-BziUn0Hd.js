import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{n as t,t as n}from"./src-DTUm4pyN.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h;function g(){return(g=e((()=>{n(),a(),o=r(),{fn:s}=__STORYBOOK_MODULE_TEST__,c={title:`Product/Compositions/Controls/BoardHeader`,component:t,parameters:{docs:{description:{component:`Product board-header composition with title, provenance, unsaved status, popularity, and save menu. All persistence and social actions are callbacks; this is not a generic page header.`}}},args:{title:`My glider`,isEditMode:!1,isSystemPattern:!1,isUnsavedDraftBoard:!1,isUnsavedEditableBoard:!1,starred:!1,stars:2,forks:1,canSave:!0,onRename:s(),onSave:s(),onSaveDraft:s(),onToggleStar:s(),onViewForks:s()},render:i(function(e,n){return(0,o.jsx)(t,{...e,onToggleStar:()=>{e.onToggleStar(),n({starred:!e.starred,stars:e.stars+(e.starred?-1:1)})}})})},l={},u={args:{isEditMode:!0,isUnsavedDraftBoard:!0,isUnsavedEditableBoard:!0,title:`New board`}},d={args:{isSystemPattern:!0,title:`Glider`}},f={args:{forkOriginTitle:`Glider`}},p={args:{canSave:!1}},m={args:{title:`A colorful spaceship with a deliberately long descriptive board title`}},h=[`SavedBoard`,`UnsavedDraft`,`SystemPattern`,`ForkOrigin`,`CannotSave`,`LongTitle`],l.parameters={...l.parameters,docs:{...l.parameters?.docs,source:{originalSource:`{}`,...l.parameters?.docs?.source}}},u.parameters={...u.parameters,docs:{...u.parameters?.docs,source:{originalSource:`{
  args: {
    isEditMode: true,
    isUnsavedDraftBoard: true,
    isUnsavedEditableBoard: true,
    title: 'New board'
  }
}`,...u.parameters?.docs?.source}}},d.parameters={...d.parameters,docs:{...d.parameters?.docs,source:{originalSource:`{
  args: {
    isSystemPattern: true,
    title: 'Glider'
  }
}`,...d.parameters?.docs?.source}}},f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{
  args: {
    forkOriginTitle: 'Glider'
  }
}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    canSave: false
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    title: 'A colorful spaceship with a deliberately long descriptive board title'
  }
}`,...m.parameters?.docs?.source}}}})))()}g();export{p as CannotSave,f as ForkOrigin,m as LongTitle,l as SavedBoard,d as SystemPattern,u as UnsavedDraft,h as __namedExportsOrder,c as default};