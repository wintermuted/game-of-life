import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{t}from"./jsx-runtime-MKhVqBIO.js";import{g as n,t as r}from"./src-DlmcCUVO.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h,g,_,v;function y(){return(y=e((()=>{r(),a(),o=t(),{expect:s,fn:c,userEvent:l,waitFor:u,within:d}=__STORYBOOK_MODULE_TEST__,f={title:`Product/Controls/PlaybackControls`,component:n,args:{isEditMode:!1,isSystemPattern:!1,activeEditTool:`grab`,isGameRunning:!1,generationSpeed:5,onEditToolChange:c(),onEnterEditMode:c(),onEnterPlayMode:c(),toggleGame:c(),nextGeneration:c(),onResetRequested:c(),updateGenerationSpeed:c()},render:i(function(e,t){return(0,o.jsx)(`div`,{className:`grid-controls-form grid-controls-form-play`,children:(0,o.jsx)(n,{...e,toggleGame:()=>{e.toggleGame(),t({isGameRunning:!e.isGameRunning})},updateGenerationSpeed:n=>{e.updateGenerationSpeed(n),t({generationSpeed:n})},onEnterEditMode:()=>{e.onEnterEditMode?.(),t({isEditMode:!0})},onEnterPlayMode:()=>{e.onEnterPlayMode?.(),t({isEditMode:!1})}})})})},p={},m={args:{isGameRunning:!0}},h={args:{isEditMode:!0}},g={args:{generationSpeed:10}},_={play:async({canvasElement:e})=>{let t=d(e);await l.click(t.getByRole(`button`,{name:`Start`})),await u(async()=>{await s(t.getByRole(`button`,{name:`Pause`})).toBeInTheDocument()})}},v=[`Default`,`Running`,`EditMode`,`SpeedLimit`,`TogglePlayback`],p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  args: {
    isGameRunning: true
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  args: {
    isEditMode: true
  }
}`,...h.parameters?.docs?.source}}},g.parameters={...g.parameters,docs:{...g.parameters?.docs,source:{originalSource:`{
  args: {
    generationSpeed: 10
  }
}`,...g.parameters?.docs?.source}}},_.parameters={..._.parameters,docs:{..._.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement
  }): Promise<void> => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', {
      name: 'Start'
    }));
    await waitFor(async (): Promise<void> => {
      await expect(canvas.getByRole('button', {
        name: 'Pause'
      })).toBeInTheDocument();
    });
  }
}`,..._.parameters?.docs?.source}}}})))()}y();export{p as Default,h as EditMode,m as Running,g as SpeedLimit,_ as TogglePlayback,v as __namedExportsOrder,f as default};