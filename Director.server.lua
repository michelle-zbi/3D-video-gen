-- Director: builds a blocky R6 actor and plays an 9-second looping gag.
-- Beat sheet (seconds):
--  0.0  actor walks toward camera
--  3.0  stops, waves
--  5.5  giant brick drops from the sky
--  6.0  impact, brick lands on actor, "OOF"
--  9.0  loop
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")

Players.CharacterAutoLoads = false
Lighting.ClockTime = 14
Lighting.Brightness = 2

local CYCLE = 9

local function part(name, size, color, parent)
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CanCollide = false
	p.Parent = parent
	return p
end

local function motor(name, p0, p1, c0, c1)
	local m = Instance.new("Motor6D")
	m.Name = name
	m.Part0 = p0
	m.Part1 = p1
	m.C0 = c0
	m.C1 = c1
	m.Parent = p0
	return m
end

-- Classic R6 rig --------------------------------------------------------
local function buildRig()
	local model = Instance.new("Model")
	model.Name = "Actor"

	local skin = Color3.fromRGB(255, 204, 153)
	local shirt = Color3.fromRGB(13, 105, 172)   -- Bright blue
	local pants = Color3.fromRGB(39, 70, 45)     -- Earth green

	local hrp = part("HumanoidRootPart", Vector3.new(2, 2, 1), skin, model)
	hrp.Transparency = 1
	hrp.Anchored = true

	local torso = part("Torso", Vector3.new(2, 2, 1), shirt, model)
	local head = part("Head", Vector3.new(2, 1, 1), skin, model)
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Head
	mesh.Scale = Vector3.new(1.25, 1.25, 1.25)
	mesh.Parent = head
	local face = Instance.new("Decal")
	face.Name = "face"
	face.Texture = "rbxasset://textures/face.png"
	face.Face = Enum.NormalId.Front
	face.Parent = head

	local ra = part("Right Arm", Vector3.new(1, 2, 1), skin, model)
	local la = part("Left Arm", Vector3.new(1, 2, 1), skin, model)
	local rl = part("Right Leg", Vector3.new(1, 2, 1), pants, model)
	local ll = part("Left Leg", Vector3.new(1, 2, 1), pants, model)

	local A = CFrame.Angles
	local pi = math.pi
	local joints = {}
	joints.Root = motor("RootJoint", hrp, torso, CFrame.new(0, 0, 0) * A(-pi / 2, pi, 0), CFrame.new(0, 0, 0) * A(-pi / 2, pi, 0))
	joints.Neck = motor("Neck", torso, head, CFrame.new(0, 1, 0) * A(-pi / 2, pi, 0), CFrame.new(0, -0.5, 0) * A(-pi / 2, pi, 0))
	joints.RS = motor("Right Shoulder", torso, ra, CFrame.new(1, 0.5, 0) * A(0, pi / 2, 0), CFrame.new(-0.5, 0.5, 0) * A(0, pi / 2, 0))
	joints.LS = motor("Left Shoulder", torso, la, CFrame.new(-1, 0.5, 0) * A(0, -pi / 2, 0), CFrame.new(0.5, 0.5, 0) * A(0, -pi / 2, 0))
	joints.RH = motor("Right Hip", torso, rl, CFrame.new(1, -1, 0) * A(0, pi / 2, 0), CFrame.new(0.5, 1, 0) * A(0, pi / 2, 0))
	joints.LH = motor("Left Hip", torso, ll, CFrame.new(-1, -1, 0) * A(0, -pi / 2, 0), CFrame.new(-0.5, 1, 0) * A(0, -pi / 2, 0))

	model.PrimaryPart = hrp
	model.Parent = workspace
	return model, joints
end

-- The falling brick ------------------------------------------------------
local brick = part("Brick", Vector3.new(6, 3, 6), Color3.fromRGB(196, 40, 28), workspace)
brick.Anchored = true
brick.Material = Enum.Material.Plastic
for i = 1, 4 do -- stud nubs on top so it reads as a brick
	local stud = part("Stud", Vector3.new(1.4, 0.6, 1.4), brick.Color, workspace)
	stud.Shape = Enum.PartType.Cylinder
	stud.Anchored = true
	stud:SetAttribute("Index", i)
	stud.Parent = brick
end

-- Floor so it is not the raw baseplate look
local floor = part("Floor", Vector3.new(60, 1, 60), Color3.fromRGB(163, 162, 165), workspace)
floor.Anchored = true
floor.CanCollide = true
floor.Material = Enum.Material.Concrete
floor.CFrame = CFrame.new(0, -0.5, 0)
for _, p in ipairs(workspace:GetChildren()) do
	if p.Name == "Baseplate" then p.Transparency = 1 end
end

local actor, J = buildRig()

-- Timeline ----------------------------------------------------------------
local START_Z, END_Z = 22, 6
local cycleStart = workspace:GetServerTimeNow()
workspace:SetAttribute("CycleStart", cycleStart)
workspace:SetAttribute("CycleLength", CYCLE)

local function smooth(a, b, t)
	t = math.clamp(t, 0, 1)
	t = t * t * (3 - 2 * t)
	return a + (b - a) * t
end

RunService.Heartbeat:Connect(function()
	local now = workspace:GetServerTimeNow()
	local t = now - cycleStart
	if t >= CYCLE then
		cycleStart = cycleStart + CYCLE
		workspace:SetAttribute("CycleStart", cycleStart)
		t = now - cycleStart
	end

	local hrp = actor.PrimaryPart
	local z, bob, swing, wave, squash = 0, 0, 0, 0, 1

	if t < 3 then
		-- walk in
		z = smooth(START_Z, END_Z, t / 3)
		local phase = t * 7
		swing = math.sin(phase) * 0.8
		bob = math.abs(math.cos(phase)) * 0.15
	else
		z = END_Z
	end
	if t >= 3 and t < 6 then
		wave = 1
	end
	if t >= 6 then
		squash = math.max(0.15, 1 - (t - 6) * 8) -- flatten fast
	end

	hrp.CFrame = CFrame.new(0, 3 * squash + bob, z) * CFrame.Angles(0, math.pi, 0) * CFrame.new(0, 0, 0)
	hrp.Size = Vector3.new(2, 2 * squash, 1)

	-- walk cycle: arms and legs alternate
	J.RS.Transform = CFrame.Angles(0, 0, swing)
	J.LS.Transform = CFrame.Angles(0, 0, swing)
	J.RH.Transform = CFrame.Angles(0, 0, -swing)
	J.LH.Transform = CFrame.Angles(0, 0, -swing)

	if wave == 1 then
		local w = math.sin((t - 3) * 10) * 0.35
		J.RS.Transform = CFrame.Angles(0, 0, -math.pi + w) -- arm straight up, wobbling
		J.Neck.Transform = CFrame.Angles(0, 0, math.sin((t - 3) * 3) * 0.15)
	else
		J.Neck.Transform = CFrame.new()
	end

	-- brick: hidden in the sky, falls from 5.5 to 6.0, then sits on the actor
	local by
	if t < 5.5 then
		by = 80
	elseif t < 6 then
		local f = (t - 5.5) / 0.5
		by = 80 - (80 - 1.9) * f * f
	else
		by = 1.9 + math.max(0, 0.6 - (t - 6) * 3) -- tiny bounce
	end
	brick.CFrame = CFrame.new(0, by, END_Z)
	for _, s in ipairs(brick:GetChildren()) do
		local i = s:GetAttribute("Index")
		local dx = (i % 2 == 0) and 1.5 or -1.5
		local dz = (i <= 2) and 1.5 or -1.5
		s.CFrame = brick.CFrame * CFrame.new(dx, 1.8, dz) * CFrame.Angles(0, 0, math.pi / 2)
	end
end)
