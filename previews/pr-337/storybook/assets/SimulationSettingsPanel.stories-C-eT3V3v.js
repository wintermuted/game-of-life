import{n as e}from"./rolldown-runtime-sJBDdmOt.js";import{i as t,t as n}from"./src-Ay_QUWTH.js";import{t as r}from"./jsx-runtime-MKhVqBIO.js";import{n as i,t as a}from"./withLiveArgs-kX_w5kA8.js";var o,s,c,l,u,d,f,p,m,h,g;function _(){return(_=e((()=>{n(),a(),o=r(),{expect:s,fn:c,userEvent:l,within:u}=__STORYBOOK_MODULE_TEST__,d={title:`Product/Compositions/Controls/SimulationSettingsPanel`,component:t,parameters:{docs:{description:{component:`Product composition of simulation overlay settings. Values and help-popover behavior are controlled by the host; this does not replace a generic checkbox primitive.`}}},args:{stabilityOverlayEnabled:!1,birthDeathPreviewEnabled:!1,onStabilityOverlayChange:c(),onBirthDeathPreviewChange:c(),onShowHelp:c(),onHideHelp:c()},render:i(function(e,n){return(0,o.jsx)(`div`,{className:`diagnostics-panel play-info-panel`,children:(0,o.jsx)(t,{...e,onStabilityOverlayChange:t=>{e.onStabilityOverlayChange(t),n({stabilityOverlayEnabled:t})},onBirthDeathPreviewChange:t=>{e.onBirthDeathPreviewChange(t),n({birthDeathPreviewEnabled:t})}})})})},f={},p={args:{stabilityOverlayEnabled:!0,birthDeathPreviewEnabled:!0}},m={globals:{locale:`es`}},h={play:async({canvasElement:e,args:t})=>{let n=u(e).getAllByRole(`checkbox`);await l.click(n[0]),await s(t.onStabilityOverlayChange).toHaveBeenCalledWith(!0),await s(n[0]).toBeChecked(),await s(n[1]).not.toBeChecked()}},g=[`DisabledOverlays`,`EnabledOverlays`,`Spanish`,`ToggleOverlays`],f.parameters={...f.parameters,docs:{...f.parameters?.docs,source:{originalSource:`{}`,...f.parameters?.docs?.source}}},p.parameters={...p.parameters,docs:{...p.parameters?.docs,source:{originalSource:`{
  args: {
    stabilityOverlayEnabled: true,
    birthDeathPreviewEnabled: true
  }
}`,...p.parameters?.docs?.source}}},m.parameters={...m.parameters,docs:{...m.parameters?.docs,source:{originalSource:`{
  globals: {
    locale: 'es'
  }
}`,...m.parameters?.docs?.source}}},h.parameters={...h.parameters,docs:{...h.parameters?.docs,source:{originalSource:`{
  play: async ({
    canvasElement,
    args
  }): Promise<void> => {
    const toggles = within(canvasElement).getAllByRole('checkbox');
    await userEvent.click(toggles[0]);
    await expect(args.onStabilityOverlayChange).toHaveBeenCalledWith(true);
    await expect(toggles[0]).toBeChecked();
    await expect(toggles[1]).not.toBeChecked();
  }
}`,...h.parameters?.docs?.source}}}})))()}_();export{f as DisabledOverlays,p as EnabledOverlays,m as Spanish,h as ToggleOverlays,g as __namedExportsOrder,d as default};