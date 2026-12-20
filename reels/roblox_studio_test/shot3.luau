-- 10 s shot on the grid neighborhood map: the character walks down the road toward camera, then waves.
-- Uses whatever character spawns (your avatar, or StarterCharacter if one is set). Client-side only.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
pcall(function() game:GetService("StarterGui"):SetCoreGuiEnabled(Enum.CoreGuiType.All, false) end)
local lp = Players.LocalPlayer
local char = lp.Character or lp.CharacterAdded:Wait()
local hum = char:WaitForChild("Humanoid")
local hrp = char:WaitForChild("HumanoidRootPart")
pcall(function() require(lp.PlayerScripts:WaitForChild("PlayerModule", 3)):GetControls():Disable() end)

local START, STOP = Vector3.new(32, 0, -12), Vector3.new(32, 0, -46)
local hipY = hrp.Position.Y - (hrp.Position.Y - hum.HipHeight - hrp.Size.Y/2) -- keep current height offset
char:PivotTo(CFrame.lookAt(Vector3.new(START.X, 6, START.Z), Vector3.new(STOP.X, 6, STOP.Z)))
hum.WalkSpeed = 8
hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None

local function smooth(a, b, t) t = math.clamp(t, 0, 1); t = t * t * (3 - 2 * t); return a + (b - a) * t end
local cam = workspace.CurrentCamera
local t0
RunService:BindToRenderStep("ShotCam", Enum.RenderPriority.Last.Value + 10, function()
	local t = t0 and (os.clock() - t0) or 0
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = 45
	local head = char:FindFirstChild("Head")
	local hp = head and head.Position or hrp.Position + Vector3.new(0, 1.5, 0)
	local d = smooth(20, 9, t / 10)
	local side = smooth(9, -3, t / 10)
	local eye = Vector3.new(STOP.X + side, hp.Y + 2.2, STOP.Z - d)
	cam.CFrame = CFrame.lookAt(eye, Vector3.new(hp.X, hp.Y - 0.8, hp.Z))
end)

task.spawn(function()
	while not workspace:GetAttribute("ShotGo") do task.wait() end
	t0 = os.clock()
	task.wait(0.4)
	hum:MoveTo(Vector3.new(STOP.X, hrp.Position.Y, STOP.Z))
	hum.MoveToFinished:Wait()
	-- face camera, then wave
	hrp.CFrame = CFrame.lookAt(hrp.Position, hrp.Position + Vector3.new(0, 0, -1))
	task.wait(0.3)
	local a = Instance.new("Animation"); a.AnimationId = "rbxassetid://507770239"  -- default R15 wave
	local animator = hum:FindFirstChildOfClass("Animator") or Instance.new("Animator", hum)
	local tr = animator:LoadAnimation(a); tr.Priority = Enum.AnimationPriority.Action; tr.Looped = true; tr:Play()
end)
return "shot2 ready: " .. char.Name .. " rig " .. tostring(hum.RigType)
