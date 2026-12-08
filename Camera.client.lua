-- Camera + overlay: follows the Director's timeline and shows the OOF card.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TweenService = game:GetService("TweenService")

pcall(function() StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.All, false) end)

local cam = workspace.CurrentCamera
cam.CameraType = Enum.CameraType.Scriptable
cam.FieldOfView = 55

local gui = Instance.new("ScreenGui")
gui.Name = "ReelOverlay"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")

local black = Instance.new("Frame")
black.Size = UDim2.fromScale(1, 1)
black.BackgroundColor3 = Color3.new(0, 0, 0)
black.BackgroundTransparency = 1
black.Parent = gui

local oof = Instance.new("TextLabel")
oof.Size = UDim2.fromScale(1, 0.3)
oof.Position = UDim2.fromScale(0, 0.35)
oof.BackgroundTransparency = 1
oof.Text = "OOF"
oof.Font = Enum.Font.FredokaOne
oof.TextScaled = true
oof.TextColor3 = Color3.new(1, 1, 1)
oof.TextStrokeTransparency = 0
oof.TextStrokeColor3 = Color3.new(0, 0, 0)
oof.TextTransparency = 1
oof.Parent = gui

local function smooth(a, b, t)
	t = math.clamp(t, 0, 1)
	t = t * t * (3 - 2 * t)
	return a + (b - a) * t
end

local Z = 6 -- where the actor stops (matches Director END_Z)

RunService.RenderStepped:Connect(function()
	local start = workspace:GetAttribute("CycleStart")
	local len = workspace:GetAttribute("CycleLength") or 9
	if not start then return end
	local t = (workspace:GetServerTimeNow() - start) % len

	local pos, look
	if t < 3 then
		-- low wide shot, slow push in while the actor walks up
		pos = Vector3.new(smooth(-6, -3, t / 3), 1.5, Z - 12)
		look = Vector3.new(0, 3, smooth(20, Z, t / 3))
	elseif t < 5.5 then
		-- medium shot on the wave
		pos = Vector3.new(-2.5, 3.5, Z - 8)
		look = Vector3.new(0, 3.5, Z)
	elseif t < 6 then
		-- tilt up to see it coming
		local f = (t - 5.5) / 0.5
		pos = Vector3.new(-2.5, 3.5, Z - 8)
		look = Vector3.new(0, smooth(3.5, 12, f), Z)
	else
		-- impact: camera shake decaying
		local s = math.max(0, 1 - (t - 6) * 2.5) * 0.6
		local shake = Vector3.new((math.random() - 0.5) * s, (math.random() - 0.5) * s, 0)
		pos = Vector3.new(-2.5, 3.5, Z - 8) + shake
		look = Vector3.new(0, 2.5, Z)
	end
	cam.CFrame = CFrame.lookAt(pos, look)

	-- OOF card: 6.6s to 8.6s, then quick fade to black for the loop point
	if t > 6.6 and t < 8.6 then
		oof.TextTransparency = 0
		black.BackgroundTransparency = 0.6
	elseif t >= 8.6 then
		oof.TextTransparency = 1
		black.BackgroundTransparency = math.max(0, 1 - (t - 8.6) / 0.4) 
		black.BackgroundTransparency = 1 - math.min(1, (t - 8.6) / 0.4)
	else
		oof.TextTransparency = 1
		black.BackgroundTransparency = 1
	end
end)
