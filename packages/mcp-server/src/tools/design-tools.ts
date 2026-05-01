import { z } from 'zod';
import type { ToolDefinition } from './define-tool.js';
import type { ZodRawShape } from 'zod';
import { CommandType } from '@vibe-design/shared';

/**
 * batch_design — Execute multiple insert/copy/update/replace/move/delete/image operations
 */
export const designTools: ToolDefinition<ZodRawShape>[] = [
  {
    name: 'batch_design',
    description: `Execute multiple insert/copy/update/replace/move/delete/image operations in a single call.

## Usage

- Keep each batch_design call to **maximum 25 operations** for optimal performance.
- For larger designs, split work into multiple batch_design calls by logical sections (e.g., screen structure first, then sidebar content, then main content).
- Avoid creating large operation objects like an insert with multiple descendants. Prefer breaking it down into many separate operations instead.
- If one of the operations fails, all previously executed operations in that block will be rolled back.
- Important: always create new binding names for every operation list, DO NOT reuse binding names across operation lists.
- A list of potential issues will be returned in the response message. Try to fix them in the next batch_design call.

## Working with Component Instances

When you insert a component instance and want to modify its descendants:

1. **Update properties** → Use U() with the instance path:
\`\`\` javascript
card=I(body,{type:"ref",ref:"CardComp"})
U(card+"/titleText",{content:"New Title"})
\`\`\`

2. **Replace a descendant entirely** → R() with the instance path:
\`\`\` javascript
card=I(body,{type:"ref",ref:"CardComp"})
newTitle=R(card+"/headerSlot",{type:"text",content:"Custom Title"})
\`\`\`

3. **Add new children** → Use I() on regular frames or document root:
\`\`\` javascript
container=I(body,{type:"frame",layout:"vertical"})
item=I(container,{type:"text",content:"New item"})
\`\`\`

## Operation list format

You can create a list of operations in the following syntax:

- Every single operation must follow the Javascript syntax described below.
- ONLY these operation functions are supported.
- Every single operation line must be a single operation call with a possible binding assignment and nothing else.
- For node data, always follow the Figma node schema.
- This parent node will be used for the operations inserted/copied/moved. For these operations defining a parent is REQUIRED.
- The "document" binding is a predefined binding and it references the root node of the document, ONLY use this, when creating screens and container frames. DO NOT create "document" as binding name.

## Working with Existing Frames

- Use the frame's ID directly as the parent: \`existingFrameId\`
- If you update a frame's layout/placeholder properties, insert children INTO that same frame using its ID
- To insert into a slot (a non-unique node with overridden children), use the slot's canonicalized path: \`instanceId/slotId\`

## Using bindings for paths and node ids

- You can use a binding variable name instead of an inline string an operation call
- If you want to combine it with some other binding or a string use the "+" operator
- IMPORTANT: DO NOT try to Update (U) a node's descendant that you just copied (C), since copying will recreate the descendant nodes and it will assign new IDs to those children nodes.

For example:
\`\`\` javascript
foo=I("parentId",{type:"ref",ref:"caSd2fv"})
U(foo+"/Csawf3",{content:"+240%"})
D(foo)
\`\`\`

Example - Adding content to existing frame "MmNEt":
\`\`\` javascript
U("MmNEt",{placeholder:true,layout:"horizontal",gap:16})
sidebar=I("MmNEt",{type:"ref",ref:"JRlf7",width:240})
content=I("MmNEt",{type:"frame",layout:"vertical"})
header=C("A2sa3f",content,{width:"fill_container",height:"fill_container"})
\`\`\`

Example - Inserting into a slot inside a component instance "cardInstance" with slot "contentSlot":
\`\`\` javascript
item=I("cardInstance/contentSlot",{type:"text",content:"'Example quote in slot content'"})
\`\`\`

### Examples

**Example: Dashboard layout structure (8 ops)**

Add Sidebar and main content structure to a dashboard frame. Prefer adding components directly into an existing frame.
\`\`\` javascript
sidebar=I("29c0s",{type:"ref",ref:"JRlf7",x:0,y:0,width:240,height:"fill_container"})
mainContent=I("29c0s",{type:"frame",layout:"vertical",gap:24,padding:32})
stats=I(mainContent,{type:"frame",layout:"vertical",gap:16})
card1=I(stats,{type:"ref",ref:"QMBKc",width:"fill_container",height:120})
card2=I(stats,{type:"ref",ref:"QMBKc",width:"fill_container",height:120})
card3=I(stats,{type:"ref",ref:"QMBKc",width:"fill_container",height:120})
U("FVge3x/vdS2egl",{width:"fill_container",height:"fill_container"})
U("FVge3x/gDsgE6S",{content:"Submit"})
\`\`\`

**Example: Form inputs section (8 ops)**

Add form inputs with labels to an existing content area.
\`\`\` javascript
label1=I("mainContent",{type:"ref",ref:"NKYzH"})
U(label1+"/ZopUS/jEYMs",{content:"First Name"})
input1=I("mainContent",{type:"ref",ref:"FmgD2",width:"fill_container"})
U(input1+"/CvD2R",{content:"First Name"})
input2=I("mainContent",{type:"ref",ref:"FmgD2",width:"fill_container"})
U(input2+"/CvD2R",{content:"Last Name"})
contact=R("FmgD2/vfRs3a",{ref:"1YtpE",type:"ref",width:"fill_container"})
U(contact+"/oknii",{content:"Full Name"})
\`\`\`

Copying a non-reusable frame (e.g., duplicating a screen):
\`\`\` javascript
dashboardV2=C("Xk9f2",document,{name:"Dashboard V2",positionDirection:"right",positionPadding:100})
D(dashboardV2+"/sidebar")
U(dashboardV2+"/stats/card1",{fill:"#E8F5E9"})
U(dashboardV2+"/stats/card2",{fill:"#FFF3E0"})
newContent=R(dashboardV2+"/stats/card3",{type:"text",content:"New Content"})
\`\`\`

To insert a component instance with their children overridden:
\`\`\` javascript
foo=I("pcCAt2f",{type:"ref",ref:"CMXky",children:[{type:"text",content:"0 m/h",fontSize:14}]})
\`\`\`

### Response

A list of created nodes with children (depth 2).

### Insert (I)

Definition: insertedNodeId=I(parent: string, nodeData: Schema.Child)

- Important: "id"s are always created automatically for nodes, never create "id" properties in new node data.
- An insert can only be a single node, if you want to add children to it, use bindings and do it in a new Insert (I) operation.
- When working with components (reusable: true), insert their instances as refs with their properties overridden. If you want to override properties of subcomponents use subsequent Update (U) operations.
- Use the Replace (R) operation to override children inside a component instance, e.g. 'R("myInstance/childId",{type:"text",...})'
- Returns the inserted node ID as string

### SVG Node Type

You can insert SVG content directly using \`type:"svg"\`. This uses the host canvas's SVG-parsing API (Figma's \`createNodeFromSvg()\` or MasterGo's \`createNodeFromSvgAsync()\`) to parse an SVG string and create a FrameNode containing the SVG paths.

Definition: svgNode=I(parent, {type:"svg", svg:"<svg>...</svg>", ...otherProps})

- **"svg"**: Required. A valid SVG string (e.g. \`<svg xmlns="http://www.w3.org/2000/svg" ...>...</svg>\`).
- The result is a FrameNode containing the parsed SVG vector paths.
- You can apply standard frame properties (width, height, x, y, name, etc.) alongside the svg property.
- This is ideal for inserting icons, logos, illustrations, and other vector graphics.

Examples:
\`\`\` javascript
icon=I("parentId",{type:"svg",svg:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/></svg>',name:"Icon"})
\`\`\`

### Copy (C)

Definition: copiedNodeId=C(path: string, parent: string, copyNodeData: Schema.Child & { positionPadding?: number; positionDirection?: string })

- When copying a node and modifying its descendants, you MUST use the "descendants" property in the Copy operation itself. DO NOT use separate Update operations for descendants of copied nodes.
- "path": The ID of the existing node to copy.
- "descendants": Optional, used for components. An object which keys are node IDs or paths to descendant objects inside the component.
- "positionPadding": The minimum padding distance from other element when positioning.
- "positionDirection": The direction to search for empty space relative to the node. Possible values: "top", "right", "bottom", "left"
- Copying a reusable node creates a connected instance (a 'ref' node).
- Returns the copied node ID as string

### Update (U)

Definition: U(path: string, updateData: Schema.Child)

- Update the properties of existing nodes, without listing their children.
- Use this operation to create small incremental updates to the properties of existing nodes.
- DO NOT use this operation to update the node's "children", use Replace (R) operation for that.
- This operation CANNOT change the 'id', 'type' or 'ref' properties of any node!

### Replace (R)

Definition: replacedNodeId=R(path: string, nodeData: Schema.Child)

- Replace a node in the document.
- This tool is ideal for swapping out parts of a component instance with new nodes.
- Important: "id"s are always created automatically for nodes, never create "id" properties in new node data.
- Returns the replaced node ID as string

### Move (M)

Definition: M(nodeId: string, parent: string | undefined, index?: number)

- Move a node to a different location in the node tree.
- "path": The id of the moved node. ALWAYS use a valid node id, NOT a path or binding.
- "parent": Optional parent node Id or binding
- "index": Optional new position of the moved node among its siblings. If omitted, the node is placed at the end.

### Delete (D)

Definition: D(nodeId: string)

- Delete a node from the document.
- "nodeId": The ID of the node to delete. ALWAYS use a valid node id, NOT a path or binding.

### Set Image (IMG)

Definition: IMG(nodeId: string, type: "ai" | "stock", prompt: string)

- IMPORTANT: There is NO "image" node type! Images are applied as FILLS to frame/rectangle nodes.
- Do not generate random URLs for image fills, always use the IMG operation to get an image.
- To display an image: first Insert a frame or rectangle, then use IMG to apply the image as a fill.
- "nodeId": The ID of the frame/rectangle node to apply the image fill to. Can be a valid node ID or a binding name.
- "type": Either "ai" for AI-generated images or "stock" for stock photos.
- "prompt": The text prompt describing the image to generate or search keywords for finding the stock image.

Examples:
\`\`\` javascript
heroImg=I("parentId",{type:"frame",name:"Hero Image",width:400,height:300})
IMG(heroImg,"ai","modern office workspace bright")
\`\`\`

## Key Points

- Every Insert (I), Copy (C) and Replace (R) operation MUST have a binding name.
- Bindings only work within the same batch_design call for parent references.
- Operations execute sequentially; on error, all operations in the list will be rolled back.
- The 'placeholder:true' property marks a frame as a container for child content.`,
    schema: {
      operations: z.string().describe('List of insert/copy/update/replace/move/delete/image operations to execute based on the format in the tool description. Aim for maximum 25 operations per call.'),
    },
    command: CommandType.BATCH_DESIGN,
  },
];
