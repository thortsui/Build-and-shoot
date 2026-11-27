// The five map layouts. Units: cm. Spawn ring (r = 21 m, every 45 deg from 22.5 deg) must stay clear
// in every layout (checked by the self-test). Props come from Tools/Art; collision is added here by hand.

#include "BASArena.h"
#include "BASAssets.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
	FLinearColor Hex(uint32 RGB)
	{
		return FLinearColor::FromSRGBColor(FColor((RGB >> 16) & 0xff, (RGB >> 8) & 0xff, RGB & 0xff));
	}

	bool NoSkip(int32, int32) { return false; }

	/** Yaw (deg) that turns local +Y toward the arena centre from (X, Y). */
	float YFacingCentre(float X, float Y)
	{
		return FMath::RadiansToDegrees(FMath::Atan2(-Y, -X)) - 90.f;
	}
}

// =====================================================================================================
// 糖果樂園 Candy Land
// =====================================================================================================
void ABASArena::BuildCandy()
{
	constexpr float CakeRadius = 450.f, CakeHeight = 150.f;
	constexpr float BlockHalf = 300.f, BlockHeight = 300.f, BlockCenter = 1700.f;
	constexpr float ShuttleY = 1850.f, ShuttleEndX = BlockCenter - BlockHalf - 150.f, LiftY = ShuttleEndX;

	BuildFloor(TEXT("SM_CandyTile"), [](int32 X, int32 Y) { return ((X + Y) % 2) ? Hex(0xffd3e6) : Hex(0xfff1d6); }, NoSkip);
	BuildFence(TEXT("SM_CandyFence"));

	// Centre cake with ramps east and west, cupcake on top.
	Place(Visual(TEXT("SM_CandyCake")), FVector::ZeroVector);
	BlockCylinder(FVector::ZeroVector, CakeRadius, CakeHeight);
	{
		const float RampLen = 600.f, LowX = CakeRadius - 20.f + RampLen;
		AddRamp(TEXT("SM_CandyRampLow"), FVector(LowX, 0.f, 0.f), 180.f, RampLen, CakeHeight, 300.f);
		AddRamp(TEXT("SM_CandyRampLow"), FVector(-LowX, 0.f, 0.f), 0.f, RampLen, CakeHeight, 300.f);
	}
	Place(Visual(TEXT("SM_CandyCupcake")), FVector(0.f, 0.f, CakeHeight));
	BlockCylinder(FVector(0.f, 0.f, CakeHeight), 95.f, 160.f);

	// Corner jelly blocks; NE/SW ramps, SE/NW lifts.
	struct FCorner { float SX, SY; const TCHAR* Mesh; };
	const FCorner Corners[] = {
		{  1.f,  1.f, TEXT("SM_CandyBlockMint") }, { -1.f, -1.f, TEXT("SM_CandyBlockLav") },
		{  1.f, -1.f, TEXT("SM_CandyBlockLemon") }, { -1.f,  1.f, TEXT("SM_CandyBlockSky") },
	};
	for (const FCorner& K : Corners)
	{
		const FVector C(K.SX * BlockCenter, K.SY * BlockCenter, 0.f);
		Place(Visual(K.Mesh), C);
		BlockBox(C + FVector(0.f, 0.f, BlockHeight * 0.5f), FVector(BlockHalf * 2.f, BlockHalf * 2.f, BlockHeight));
	}
	{
		const float RampLen = 800.f, LowY = BlockCenter - BlockHalf + 20.f - RampLen;
		AddRamp(TEXT("SM_CandyRampHigh"), FVector(BlockCenter, LowY, 0.f), 90.f, RampLen, BlockHeight, 300.f);
		AddRamp(TEXT("SM_CandyRampHigh"), FVector(-BlockCenter, -LowY, 0.f), -90.f, RampLen, BlockHeight, 300.f);
	}
	AddMover(TEXT("SM_CandyBiscuit"), FVector(BlockCenter, -LiftY, 0.f), FVector(BlockCenter, -LiftY, BlockHeight), 2.5f, 2.f, 0.f);
	AddMover(TEXT("SM_CandyBiscuit"), FVector(-BlockCenter, LiftY, 0.f), FVector(-BlockCenter, LiftY, BlockHeight), 2.5f, 2.f, 4.5f);
	AddMover(TEXT("SM_CandyBiscuit"), FVector(-ShuttleEndX, ShuttleY, BlockHeight), FVector(ShuttleEndX, ShuttleY, BlockHeight), 8.f, 2.5f, 0.f);
	AddMover(TEXT("SM_CandyBiscuit"), FVector(ShuttleEndX, -ShuttleY, BlockHeight), FVector(-ShuttleEndX, -ShuttleY, BlockHeight), 8.f, 2.5f, 0.f);

	// Low covers.
	for (const FVector& P : { FVector(900.f, 900.f, 0.f), FVector(-900.f, 900.f, 0.f), FVector(900.f, -900.f, 0.f), FVector(-900.f, -900.f, 0.f) })
	{
		Place(Visual(TEXT("SM_CandyGumdrop")), P, FRotator(0.f, P.X * 0.03f, 0.f));
		BlockCylinder(P, 95.f, 100.f);
	}
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_CandyMarshmallow")), FVector(S * 1350.f, 0.f, 0.f));
		BlockBox(FVector(S * 1350.f, 0.f, 50.f), FVector(100.f, 300.f, 100.f));
		Place(Visual(TEXT("SM_CandyMarshmallow")), FVector(0.f, S * 1350.f, 0.f), FRotator(0.f, 90.f, 0.f));
		BlockBox(FVector(0.f, S * 1350.f, 50.f), FVector(300.f, 100.f, 100.f));
	}
	for (const FVector& P : { FVector(1950.f, 0.f, 0.f), FVector(-1950.f, 0.f, 0.f), FVector(0.f, 1950.f, 0.f), FVector(0.f, -1950.f, 0.f) })
	{
		Place(Visual(TEXT("SM_CandyCupcake")), P);
		BlockCylinder(P, 95.f, 160.f);
	}

	// Decorations outside the fence.
	FRandomStream R(20261116);
	BuildGround(Hex(0x9be8c4));
	{
		UInstancedStaticMeshComponent* Hill = Visual(TEXT("SM_CandyHill"));
		for (int32 i = 0; i < 16; ++i)
		{
			const float A = 2.f * PI * (i + R.FRandRange(-0.3f, 0.3f)) / 16.f;
			const float D = R.FRandRange(6500.f, 11000.f);
			PlaceScaled(Hill, FVector(FMath::Cos(A) * D, FMath::Sin(A) * D, -10.f), FRotator(0.f, R.FRandRange(0.f, 360.f), 0.f),
				FVector(R.FRandRange(1.2f, 2.4f), R.FRandRange(1.2f, 2.4f), R.FRandRange(0.8f, 1.8f)));
		}
	}
	{
		const TCHAR* Tall[] = { TEXT("SM_CandyLollipop"), TEXT("SM_CandyLollipop2"), TEXT("SM_CandyIceCream") };
		for (int32 i = 0; i < 18; ++i)
		{
			const float A = 2.f * PI * (i + R.FRandRange(-0.25f, 0.25f)) / 18.f;
			const float D = R.FRandRange(3300.f, 4800.f);
			const float Yaw = FMath::RadiansToDegrees(A) + 90.f + R.FRandRange(-20.f, 20.f); // lollipop faces the arena
			Place(Visual(Tall[i % 3]), FVector(FMath::Cos(A) * D, FMath::Sin(A) * D, 0.f), FRotator(0.f, Yaw, R.FRandRange(-6.f, 6.f)), R.FRandRange(0.9f, 1.4f));
		}
		for (int32 i = 0; i < 7; ++i)
		{
			const float A = 2.f * PI * (i + 0.5f) / 7.f;
			const float D = R.FRandRange(5200.f, 6500.f);
			Place(Visual(TEXT("SM_CandyDonut")), FVector(FMath::Cos(A) * D, FMath::Sin(A) * D, 250.f), FRotator(R.FRandRange(10.f, 25.f), R.FRandRange(0.f, 360.f), 0.f), R.FRandRange(1.4f, 2.2f));
		}
		for (int32 i = 0; i < 14; ++i)
		{
			const float A = 2.f * PI * (i + R.FRandRange(-0.4f, 0.4f)) / 14.f;
			const float D = R.FRandRange(2900.f, 3500.f);
			Place(Visual((i % 2) ? TEXT("SM_CandyGumdrop") : TEXT("SM_CandyCupcake")), FVector(FMath::Cos(A) * D, FMath::Sin(A) * D, 0.f), FRotator(0.f, R.FRandRange(0.f, 360.f), 0.f), R.FRandRange(1.5f, 2.8f));
		}
	}
	BuildClouds(16, 7000.f, 16000.f);
	BuildLighting(FLook());

	AddProbe(TEXT("cake top is 1.5 m"), 250.f, -50.f, 150.f);
	AddProbe(TEXT("cake ramp halfway is 0.75 m"), 730.f, 0.f, 75.f, true);
	AddProbe(TEXT("west cake ramp halfway"), -730.f, 0.f, 75.f, true);
	AddProbe(TEXT("corner block top is 3 m"), 1700.f, 1650.f, 300.f);
	AddProbe(TEXT("corner ramp halfway is 1.5 m"), 1700.f, 1020.f, 150.f, true);
	AddProbe(TEXT("SW corner ramp halfway"), -1700.f, -1020.f, 150.f, true);
	AddTour(TEXT("01d_high"), FVector(1850.f, 1850.f, 395.f), FRotator(-14.f, 225.f, 0.f));
	AddTour(TEXT("01e_centre"), FVector(300.f, -250.f, 245.f), FRotator(6.f, 125.f, 0.f));
}

// =====================================================================================================
// 玩具積木房 Toy Room
// =====================================================================================================
void ABASArena::BuildToy()
{
	const FLinearColor Mats[] = { Hex(0xffa3a3), Hex(0xa3d4ff), Hex(0xffe39a), Hex(0xa8ecb9) };
	BuildFloor(TEXT("SM_ToyTile"), [&Mats](int32 X, int32 Y) { return Mats[(X + 2 * Y) % 4]; }, NoSkip);
	BuildFence(TEXT("SM_ToyFence"));

	// Centre: 8 x 8 m blue brick (1.5 m) with a red 3 x 3 m brick on top (3 m), slides north and south.
	Place(Visual(TEXT("SM_ToyBase")), FVector::ZeroVector);
	BlockBox(FVector(0.f, 0.f, 75.f), FVector(800.f, 800.f, 150.f));
	Place(Visual(TEXT("SM_ToyTop")), FVector(0.f, 0.f, 150.f));
	BlockBox(FVector(0.f, 0.f, 225.f), FVector(300.f, 300.f, 150.f));
	AddRamp(TEXT("SM_ToySlide"), FVector(0.f, 980.f, 0.f), -90.f, 600.f, 150.f, 300.f);
	AddRamp(TEXT("SM_ToySlide"), FVector(0.f, -980.f, 0.f), 90.f, 600.f, 150.f, 300.f);

	// East / west: 4 x 10 m purple bricks (2.5 m) with slides toward the centre and a lift beside each.
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_ToyPlatform")), FVector(S * 1800.f, 0.f, 0.f));
		BlockBox(FVector(S * 1800.f, 0.f, 125.f), FVector(400.f, 1000.f, 250.f));
		AddRamp(TEXT("SM_ToySlideHigh"), FVector(S * 820.f, 0.f, 0.f), S > 0.f ? 0.f : 180.f, 800.f, 250.f, 300.f);
	}
	AddMover(TEXT("SM_ToyPad"), FVector(1450.f, -350.f, 0.f), FVector(1450.f, -350.f, 250.f), 2.5f, 2.f, 0.f);
	AddMover(TEXT("SM_ToyPad"), FVector(-1450.f, 350.f, 0.f), FVector(-1450.f, 350.f, 250.f), 2.5f, 2.f, 4.5f);

	// Covers: wooden ABC cubes, bricks, balls, cube stacks in the corners.
	const TCHAR* Cubes[] = { TEXT("SM_ToyCubeA"), TEXT("SM_ToyCubeB"), TEXT("SM_ToyCubeC") };
	int32 k = 0;
	for (const FVector& P : { FVector(900.f, 1300.f, 0.f), FVector(-900.f, 1300.f, 0.f), FVector(900.f, -1300.f, 0.f), FVector(-900.f, -1300.f, 0.f),
		FVector(1250.f, 1000.f, 0.f), FVector(-1250.f, -1000.f, 0.f) })
	{
		const FRotator Rot(0.f, 15.f * k, 0.f);
		Place(Visual(Cubes[k % 3]), P, Rot);
		BlockBox(P + FVector(0.f, 0.f, 50.f), FVector(100.f, 100.f, 100.f), Rot);
		++k;
	}
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_ToyBrick")), FVector(0.f, S * 1750.f, 0.f));
		BlockBox(FVector(0.f, S * 1750.f, 50.f), FVector(200.f, 100.f, 100.f));
	}
	for (const FVector& P : { FVector(650.f, 650.f, 0.f), FVector(-650.f, 650.f, 0.f), FVector(650.f, -650.f, 0.f), FVector(-650.f, -650.f, 0.f) })
	{
		Place(Visual(TEXT("SM_ToyBall")), P, FRotator(0.f, P.X * 0.1f, 0.f));
		BlockCylinder(P, 58.f, 120.f);
	}
	for (const FVector& P : { FVector(2050.f, 2050.f, 0.f), FVector(-2050.f, 2050.f, 0.f), FVector(2050.f, -2050.f, 0.f), FVector(-2050.f, -2050.f, 0.f) })
	{
		Place(Visual(Cubes[k % 3]), P);
		Place(Visual(Cubes[(k + 1) % 3]), P + FVector(0.f, 0.f, 100.f), FRotator(0.f, 30.f, 0.f));
		BlockBox(P + FVector(0.f, 0.f, 100.f), FVector(110.f, 110.f, 200.f));
		++k;
	}

	// The room around the play mat: wooden floor, striped walls, giant toys.
	FRandomStream R(42);
	BuildGround(Hex(0xe8bd86));
	{
		UInstancedStaticMeshComponent* Wall = Visual(TEXT("SM_ToyRoomWall"));
		for (int32 i = 0; i < 5; ++i)
		{
			const float T = -8000.f + 4000.f * i;
			PlaceScaled(Wall, FVector(10000.f, T, 0.f), FRotator(0.f, 180.f, 0.f), FVector(2.f));
			PlaceScaled(Wall, FVector(-10000.f, T, 0.f), FRotator::ZeroRotator, FVector(2.f));
			PlaceScaled(Wall, FVector(T, 10000.f, 0.f), FRotator(0.f, -90.f, 0.f), FVector(2.f));
			PlaceScaled(Wall, FVector(T, -10000.f, 0.f), FRotator(0.f, 90.f, 0.f), FVector(2.f));
		}
	}
	Scatter(TEXT("SM_ToyCrayonRed"), 4, 3300.f, 5000.f, 1.0f, 1.4f, R);
	Scatter(TEXT("SM_ToyCrayonBlue"), 4, 3300.f, 5000.f, 1.0f, 1.4f, R);
	Scatter(TEXT("SM_ToyCrayonGreen"), 4, 3300.f, 5000.f, 1.0f, 1.4f, R);
	Place(Visual(TEXT("SM_ToyBear")), FVector(-4300.f, 3200.f, 0.f), FRotator(0.f, YFacingCentre(-4300.f, 3200.f), 0.f), 1.6f);
	Place(Visual(TEXT("SM_ToyBear")), FVector(5200.f, -2600.f, 0.f), FRotator(0.f, YFacingCentre(5200.f, -2600.f), 0.f), 1.3f);
	Place(Visual(TEXT("SM_ToyRings")), FVector(4200.f, 3600.f, 0.f), FRotator::ZeroRotator, 1.4f);
	Place(Visual(TEXT("SM_ToyDuck")), FVector(-3600.f, -4300.f, 0.f), FRotator(0.f, 50.f, 0.f), 1.2f);
	Place(Visual(TEXT("SM_ToyRocket")), FVector(4400.f, -4300.f, 0.f), FRotator::ZeroRotator, 1.5f);
	Place(Visual(TEXT("SM_ToyRocket")), FVector(-5200.f, -800.f, 0.f), FRotator(0.f, 40.f, 0.f), 1.1f);
	Scatter(TEXT("SM_ToyBall"), 8, 3000.f, 6000.f, 2.5f, 4.5f, R);
	Scatter(TEXT("SM_ToyCubeA"), 6, 3000.f, 6500.f, 2.f, 4.f, R);
	Scatter(TEXT("SM_ToyCubeB"), 6, 3000.f, 6500.f, 2.f, 4.f, R);
	Scatter(TEXT("SM_ToyCubeC"), 6, 3000.f, 6500.f, 2.f, 4.f, R);
	BuildClouds(10, 12000.f, 20000.f);

	FLook L;
	L.Sun = FRotator(-55.f, 120.f, 0.f);
	L.FogColor = Hex(0xe8f0ff);
	L.FogDensity = 0.008f;
	L.Saturation = 1.15f;
	BuildLighting(L);

	AddProbe(TEXT("centre brick top is 1.5 m"), 280.f, -280.f, 150.f);
	AddProbe(TEXT("top brick is 3 m"), 0.f, 0.f, 300.f);
	AddProbe(TEXT("north slide halfway is 0.75 m"), 0.f, 690.f, 75.f, true);
	AddProbe(TEXT("east platform top is 2.5 m"), 1800.f, 300.f, 250.f);
	AddProbe(TEXT("east slide halfway is 1.25 m"), 1220.f, 0.f, 125.f, true);
	AddProbe(TEXT("west slide halfway"), -1220.f, 0.f, 125.f, true);
	AddTour(TEXT("01d_high"), FVector(1850.f, 400.f, 345.f), FRotator(-10.f, 200.f, 0.f));
	AddTour(TEXT("01e_centre"), FVector(280.f, 280.f, 245.f), FRotator(4.f, 45.f, 0.f));
}

// =====================================================================================================
// 冰雪王國 Ice Kingdom
// =====================================================================================================
void ABASArena::BuildIce()
{
	// Snow floor with a frozen lake (centre 20 x 20 m).
	auto IsLake = [](int32 X, int32 Y) { return X >= 3 && X <= 6 && Y >= 3 && Y <= 6; };
	BuildFloor(TEXT("SM_IceTile"), [&IsLake](int32 X, int32 Y) { return IsLake(X, Y) ? Hex(0xa6dcff) : (((X + Y) % 2) ? Hex(0xffffff) : Hex(0xe9f3ff)); }, NoSkip);
	if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(Visual(TEXT("SM_IceTile"), Hex(0xa6dcff))->GetMaterial(0)))
	{
		MID->SetScalarParameterValue(TEXT("Roughness"), 0.08f); // glassy ice
	}
	BuildFence(TEXT("SM_IceFence"));

	// Ice crystals in the middle of the lake (tall cover).
	Place(Visual(TEXT("SM_IceCrystals")), FVector::ZeroVector);
	BlockCylinder(FVector::ZeroVector, 110.f, 350.f);

	// North and south snow plateaus (12 x 5 m, 2 m) with ramps at both ends.
	for (float S : { 1.f, -1.f })
	{
		const float Y = S * 1500.f;
		Place(Visual(TEXT("SM_IcePlateau")), FVector(0.f, Y, 0.f));
		BlockBox(FVector(0.f, Y, 100.f), FVector(1200.f, 500.f, 200.f));
		AddRamp(TEXT("SM_IceRamp"), FVector(1180.f, Y, 0.f), 180.f, 600.f, 200.f, 300.f);
		AddRamp(TEXT("SM_IceRamp"), FVector(-1180.f, Y, 0.f), 0.f, 600.f, 200.f, 300.f);
	}
	// Two ice floes ferry across the lake between the plateaus (2 m up).
	AddMover(TEXT("SM_IceFloe"), FVector(300.f, 1100.f, 200.f), FVector(300.f, -1100.f, 200.f), 7.f, 2.5f, 0.f);
	AddMover(TEXT("SM_IceFloe"), FVector(-300.f, -1100.f, 200.f), FVector(-300.f, 1100.f, 200.f), 7.f, 2.5f, 0.f);

	// Igloos in the corners (doorway toward the centre).
	for (const FVector& P : { FVector(1800.f, 1800.f, 0.f), FVector(-1800.f, 1800.f, 0.f), FVector(1800.f, -1800.f, 0.f), FVector(-1800.f, -1800.f, 0.f) })
	{
		const float Yaw = YFacingCentre(P.X, P.Y);
		Place(Visual(TEXT("SM_IceIgloo")), P, FRotator(0.f, Yaw, 0.f));
		BlockCylinder(P, 185.f, 180.f);
		const FVector Door = FRotator(0.f, Yaw + 90.f, 0.f).Vector();
		BlockBox(P + Door * 230.f + FVector(0.f, 0.f, 35.f), FVector(90.f, 140.f, 70.f), FRotator(0.f, Yaw + 90.f, 0.f));
	}
	// Snowmen and ice blocks.
	for (const FVector& P : { FVector(1300.f, 0.f, 0.f), FVector(-1300.f, 0.f, 0.f), FVector(700.f, 700.f, 0.f), FVector(-700.f, -700.f, 0.f) })
	{
		Place(Visual(TEXT("SM_IceSnowman")), P, FRotator(0.f, YFacingCentre(P.X, P.Y), 0.f));
		BlockCylinder(P, 55.f, 200.f);
	}
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_IceBlock")), FVector(S * 1950.f, 0.f, 0.f));
		BlockBox(FVector(S * 1950.f, 0.f, 55.f), FVector(100.f, 200.f, 110.f));
		Place(Visual(TEXT("SM_IceBlock")), FVector(S * 1000.f, S * -1000.f, 0.f), FRotator(0.f, 90.f, 0.f));
		BlockBox(FVector(S * 1000.f, S * -1000.f, 55.f), FVector(200.f, 100.f, 110.f));
	}

	// Snowy world: mountains, pine forest, giant crystals and snowmen.
	FRandomStream R(7);
	BuildGround(Hex(0xf4f9ff));
	Scatter(TEXT("SM_IcePine"), 46, 3000.f, 7500.f, 1.0f, 2.2f, R);
	Scatter(TEXT("SM_IceMountain"), 12, 11000.f, 16000.f, 1.0f, 1.8f, R);
	Scatter(TEXT("SM_IceCrystals"), 8, 3200.f, 5000.f, 2.5f, 4.5f, R);
	Scatter(TEXT("SM_IceSnowman"), 5, 3300.f, 4500.f, 2.5f, 3.5f, R, true, 90.f);
	Scatter(TEXT("SM_IceIgloo"), 4, 4500.f, 6000.f, 1.5f, 2.2f, R);
	BuildClouds(14, 8000.f, 16000.f);

	FLook L;
	L.Sun = FRotator(-38.f, -40.f, 0.f);
	L.SunIntensity = 9.f;
	L.SunColor = FLinearColor(0.96f, 0.98f, 1.f);
	L.SkyIntensity = 2.4f;
	L.SkyLuminance = FLinearColor(1.6f, 1.8f, 2.3f);
	L.FogColor = Hex(0xdcefff);
	L.FogDensity = 0.02f;
	L.Saturation = 1.05f;
	L.ExposureBias = 0.6f;
	BuildLighting(L);

	AddProbe(TEXT("lake is walkable at ground level"), -500.f, 300.f, 0.f);
	AddProbe(TEXT("north plateau top is 2 m"), 0.f, 1600.f, 200.f);
	AddProbe(TEXT("plateau ramp halfway is 1 m"), 880.f, 1500.f, 100.f, true);
	AddProbe(TEXT("south-west plateau ramp halfway"), -880.f, -1500.f, 100.f, true);
	AddTour(TEXT("01d_high"), FVector(0.f, 1650.f, 295.f), FRotator(-10.f, -90.f, 0.f));
	AddTour(TEXT("01e_centre"), FVector(-600.f, -300.f, 100.f), FRotator(2.f, 45.f, 0.f));
}

// =====================================================================================================
// 海灘水上樂園 Beach Water Park
// =====================================================================================================
void ABASArena::BuildBeach()
{
	constexpr float PoolHalf = 500.f, PoolDepth = 40.f;
	auto IsPool = [](int32 X, int32 Y) { return (X == 4 || X == 5) && (Y == 4 || Y == 5); };
	BuildFloor(TEXT("SM_BeachTile"), [](int32 X, int32 Y) { return ((X + Y) % 2) ? Hex(0xffe6b3) : Hex(0xfcd99c); }, IsPool, false);
	// Floor collision with a 10 x 10 m hole for the shallow pool (40 cm deep: you can step in and out).
	const float H = HalfSize;
	BlockBox(FVector(0.f, (H + PoolHalf) * 0.5f, -50.f), FVector(2.f * H, H - PoolHalf, 100.f));
	BlockBox(FVector(0.f, -(H + PoolHalf) * 0.5f, -50.f), FVector(2.f * H, H - PoolHalf, 100.f));
	BlockBox(FVector((H + PoolHalf) * 0.5f, 0.f, -50.f), FVector(H - PoolHalf, 2.f * PoolHalf, 100.f));
	BlockBox(FVector(-(H + PoolHalf) * 0.5f, 0.f, -50.f), FVector(H - PoolHalf, 2.f * PoolHalf, 100.f));
	BlockBox(FVector(0.f, 0.f, -PoolDepth - 50.f), FVector(2.f * PoolHalf, 2.f * PoolHalf, 100.f));
	Place(Visual(TEXT("SM_BeachPool")), FVector::ZeroVector);
	if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(Visual(TEXT("SM_BeachPool"))->GetMaterial(0)))
	{
		MID->SetScalarParameterValue(TEXT("Roughness"), 0.1f);
	}
	Place(Visual(TEXT("SM_BeachFloat")), FVector(-250.f, 200.f, -30.f));
	Place(Visual(TEXT("SM_BeachBall")), FVector(250.f, -200.f, -PoolDepth));
	BlockCylinder(FVector(250.f, -200.f, -PoolDepth), 58.f, 120.f);
	BuildFence(TEXT("SM_BeachFence"));

	// Lifeguard towers east and west (3 m) with water slides toward the pool, inflatable lifts beside them.
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_BeachTower")), FVector(S * 1800.f, 0.f, 0.f), FRotator(0.f, S > 0.f ? 0.f : 180.f, 0.f));
		BlockBox(FVector(S * 1800.f, 0.f, 150.f), FVector(500.f, 500.f, 300.f));
		AddRamp(TEXT("SM_BeachSlide"), FVector(S * 670.f, 0.f, 0.f), S > 0.f ? 0.f : 180.f, 900.f, 300.f, 300.f);
	}
	AddMover(TEXT("SM_BeachRaft"), FVector(1800.f, 400.f, 0.f), FVector(1800.f, 400.f, 300.f), 2.5f, 2.f, 0.f);
	AddMover(TEXT("SM_BeachRaft"), FVector(-1800.f, -400.f, 0.f), FVector(-1800.f, -400.f, 300.f), 2.5f, 2.f, 4.5f);

	// Boardwalk piers north and south (1.5 m) with ramps at both ends.
	for (float S : { 1.f, -1.f })
	{
		const float Y = S * 1700.f;
		Place(Visual(TEXT("SM_BeachPier")), FVector(0.f, Y, 0.f));
		BlockBox(FVector(0.f, Y, 75.f), FVector(1400.f, 300.f, 150.f));
		AddRamp(TEXT("SM_BeachPierRamp"), FVector(1280.f, Y, 0.f), 180.f, 600.f, 150.f, 300.f);
		AddRamp(TEXT("SM_BeachPierRamp"), FVector(-1280.f, Y, 0.f), 0.f, 600.f, 150.f, 300.f);
	}

	// Covers: sandcastles, surfboards, beach balls; palms in the corners.
	for (const FVector& P : { FVector(1200.f, 600.f, 0.f), FVector(-1200.f, -600.f, 0.f), FVector(1200.f, -600.f, 0.f), FVector(-1200.f, 600.f, 0.f) })
	{
		Place(Visual(TEXT("SM_BeachCastle")), P, FRotator(0.f, P.Y > 0.f ? 0.f : 180.f, 0.f));
		BlockBox(P + FVector(0.f, 0.f, 75.f), FVector(200.f, 200.f, 150.f));
	}
	int32 k = 0;
	for (const FVector& P : { FVector(900.f, 1150.f, 0.f), FVector(-900.f, 1150.f, 0.f), FVector(900.f, -1150.f, 0.f), FVector(-900.f, -1150.f, 0.f) })
	{
		const FRotator Rot(0.f, 30.f + 40.f * k, 0.f);
		Place(Visual((k % 2) ? TEXT("SM_BeachSurfA") : TEXT("SM_BeachSurfB")), P, Rot);
		BlockBox(P + FVector(0.f, 0.f, 110.f), FVector(64.f, 18.f, 220.f), Rot);
		++k;
	}
	for (const FVector& P : { FVector(400.f, 1150.f, 0.f), FVector(-400.f, -1150.f, 0.f) })
	{
		Place(Visual(TEXT("SM_BeachBall")), P, FRotator(0.f, P.X, 0.f));
		BlockCylinder(P, 58.f, 120.f);
	}
	for (const FVector& P : { FVector(2150.f, 2150.f, 0.f), FVector(-2150.f, 2150.f, 0.f), FVector(2150.f, -2150.f, 0.f), FVector(-2150.f, -2150.f, 0.f) })
	{
		// The trunk leans along +X: point it outward, into the corner.
		Place(Visual(TEXT("SM_BeachPalm")), P, FRotator(0.f, FMath::RadiansToDegrees(FMath::Atan2(P.Y, P.X)), 0.f));
		BlockCylinder(P, 35.f, 400.f);
	}

	// The seaside: sand, ocean, islands, lighthouse, palms, umbrellas.
	FRandomStream R(99);
	{
		// Sand around the arena, with a hole where the pool is (a single slab would cover the pool).
		UInstancedStaticMeshComponent* Sand = MakeISM(BASAssets::Cube(), BASAssets::MakeCandy(this, Hex(0xffe3a8)), false, true);
		const float G = 5500.f, Top = -5.f;
		AddBox(Sand, FVector(0.f, (G + PoolHalf) * 0.5f, Top - 100.f), FVector(2.f * G, G - PoolHalf, 200.f));
		AddBox(Sand, FVector(0.f, -(G + PoolHalf) * 0.5f, Top - 100.f), FVector(2.f * G, G - PoolHalf, 200.f));
		AddBox(Sand, FVector((G + PoolHalf) * 0.5f, 0.f, Top - 100.f), FVector(G - PoolHalf, 2.f * PoolHalf, 200.f));
		AddBox(Sand, FVector(-(G + PoolHalf) * 0.5f, 0.f, Top - 100.f), FVector(G - PoolHalf, 2.f * PoolHalf, 200.f));
	}
	{
		UInstancedStaticMeshComponent* Sea = MakeISM(BASAssets::Cube(), BASAssets::MakeCandy(this, Hex(0x3cc3ee)), false, true);
		Sea->SetCastShadow(false);
		if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(Sea->GetMaterial(0)))
		{
			MID->SetScalarParameterValue(TEXT("Roughness"), 0.05f);
		}
		AddBox(Sea, FVector(0.f, 0.f, -160.f), FVector(80000.f, 80000.f, 200.f)); // top at -60, under the beach
	}
	Scatter(TEXT("SM_BeachPalm"), 22, 3000.f, 5200.f, 1.0f, 1.6f, R);
	Scatter(TEXT("SM_BeachUmbrella"), 8, 2900.f, 4800.f, 1.5f, 2.2f, R);
	Scatter(TEXT("SM_BeachUmbrella2"), 8, 2900.f, 4800.f, 1.5f, 2.2f, R);
	Scatter(TEXT("SM_BeachCastle"), 6, 3200.f, 5000.f, 2.f, 3.5f, R);
	Scatter(TEXT("SM_BeachBall"), 6, 3000.f, 5000.f, 2.f, 3.5f, R);
	Scatter(TEXT("SM_BeachIsland"), 6, 14000.f, 22000.f, 1.5f, 3.f, R, false, 0.f, -80.f);
	Place(Visual(TEXT("SM_BeachLighthouse")), FVector(-4800.f, 3800.f, 0.f), FRotator::ZeroRotator, 1.3f);
	Place(Visual(TEXT("SM_BeachRaft")), FVector(7000.f, 1500.f, -40.f), FRotator(0.f, 20.f, 0.f), 1.5f);
	BuildClouds(16, 8000.f, 18000.f);

	FLook L;
	L.Sun = FRotator(-60.f, 200.f, 0.f);
	L.SunIntensity = 10.f;
	L.SkyLuminance = FLinearColor(1.5f, 1.8f, 2.3f);
	L.FogColor = Hex(0xd5f3ff);
	L.FogDensity = 0.006f;
	L.Saturation = 1.18f;
	L.ExposureBias = 0.3f;
	BuildLighting(L);

	AddProbe(TEXT("pool floor is 40 cm down"), 0.f, 300.f, -40.f);
	AddProbe(TEXT("tower top is 3 m"), 1800.f, -150.f, 300.f);
	AddProbe(TEXT("slide halfway is 1.5 m"), 1120.f, 0.f, 150.f, true);
	AddProbe(TEXT("west slide halfway"), -1120.f, 0.f, 150.f, true);
	AddProbe(TEXT("pier top is 1.5 m"), 0.f, 1700.f, 150.f);
	AddProbe(TEXT("pier ramp halfway is 0.75 m"), 980.f, -1700.f, 75.f, true);
	AddTour(TEXT("01d_high"), FVector(1950.f, -150.f, 395.f), FRotator(-12.f, 180.f, 0.f));
	AddTour(TEXT("01e_centre"), FVector(-300.f, -300.f, 60.f), FRotator(2.f, 45.f, 0.f));
}

// =====================================================================================================
// 蒸氣齒輪工廠 Steam Gear Factory
// =====================================================================================================
void ABASArena::BuildFactory()
{
	BuildFloor(TEXT("SM_FacTile"), [](int32 X, int32 Y) { return ((X + Y) % 2) ? Hex(0xa7b1bc) : Hex(0x96a1ad); }, NoSkip);
	BuildFence(TEXT("SM_FacFence"));

	// Centre: a 1 m gear platform that slowly turns (riders turn with it), ramps east and west.
	AddTurntable(TEXT("SM_FacGearPlatform"), FVector::ZeroVector, 450.f, 100.f, 12.f);
	AddRamp(TEXT("SM_FacRampLow"), FVector(930.f, 0.f, 0.f), 180.f, 500.f, 100.f, 300.f);
	AddRamp(TEXT("SM_FacRampLow"), FVector(-930.f, 0.f, 0.f), 0.f, 500.f, 100.f, 300.f);

	// North-west and north-east platforms (3 m) joined by a catwalk along the north wall.
	for (float S : { 1.f, -1.f })
	{
		const FVector C(S * 1700.f, 1700.f, 0.f);
		Place(Visual(TEXT("SM_FacPlatform")), C);
		BlockBox(C + FVector(0.f, 0.f, 150.f), FVector(600.f, 600.f, 300.f));
	}
	Place(Visual(TEXT("SM_FacCatwalk")), FVector(0.f, 1850.f, 0.f));
	BlockBox(FVector(0.f, 1850.f, 285.f), FVector(2800.f, 200.f, 30.f));
	AddRamp(TEXT("SM_FacRamp"), FVector(-1700.f, 620.f, 0.f), 90.f, 800.f, 300.f, 300.f); // NW: ramp
	AddMover(TEXT("SM_FacLift"), FVector(1700.f, 1250.f, 0.f), FVector(1700.f, 1250.f, 300.f), 2.5f, 2.f, 0.f); // NE: lift

	// South-west and south-east: big boilers (solid, 5 m).
	for (float S : { 1.f, -1.f })
	{
		const FVector C(S * 1700.f, -1700.f, 0.f);
		Place(Visual(TEXT("SM_FacBoiler")), C, FRotator(0.f, YFacingCentre(C.X, C.Y), 0.f));
		BlockCylinder(C, 250.f, 690.f);
	}

	// Covers: crates (some stacked), barrels, pipes, upright cogs.
	struct FCrate { FVector P; int32 N; float Yaw; };
	for (const FCrate& K : { FCrate{ FVector(900.f, 900.f, 0.f), 1, 10.f }, FCrate{ FVector(-900.f, 900.f, 0.f), 2, 0.f },
		FCrate{ FVector(900.f, -900.f, 0.f), 2, 25.f }, FCrate{ FVector(-900.f, -900.f, 0.f), 1, 40.f } })
	{
		for (int32 i = 0; i < K.N; ++i)
		{
			Place(Visual(TEXT("SM_FacCrate")), K.P + FVector(0.f, 0.f, 100.f * i), FRotator(0.f, K.Yaw + 12.f * i, 0.f));
		}
		BlockBox(K.P + FVector(0.f, 0.f, 50.f * K.N), FVector(105.f, 105.f, 100.f * K.N), FRotator(0.f, K.Yaw, 0.f));
	}
	for (const FVector& P : { FVector(500.f, -1250.f, 0.f), FVector(-500.f, -1250.f, 0.f), FVector(1300.f, -600.f, 0.f), FVector(-1300.f, -600.f, 0.f), FVector(0.f, 1300.f, 0.f) })
	{
		Place(Visual(TEXT("SM_FacBarrel")), P, FRotator(0.f, P.X * 0.07f, 0.f));
		BlockCylinder(P, 46.f, 110.f);
	}
	for (float S : { 1.f, -1.f })
	{
		Place(Visual(TEXT("SM_FacPipe")), FVector(S * 1450.f, 0.f, 0.f));
		BlockBox(FVector(S * 1450.f, 0.f, 40.f), FVector(80.f, 300.f, 80.f));
	}
	for (const FVector& P : { FVector(0.f, -1550.f, 0.f), FVector(1000.f, 400.f, 0.f), FVector(-1000.f, -400.f, 0.f) })
	{
		Place(Visual(TEXT("SM_FacCog")), P);
		BlockBox(P + FVector(0.f, 0.f, 95.f), FVector(185.f, 40.f, 190.f));
	}

	// The factory town: sheds, chimneys with steam, big turning gears.
	FRandomStream R(5);
	BuildGround(Hex(0xc7b39a));
	Scatter(TEXT("SM_FacShed"), 10, 4000.f, 7500.f, 1.0f, 1.5f, R, true, 90.f);
	{
		UInstancedStaticMeshComponent* Chimney = Visual(TEXT("SM_FacChimney"));
		UInstancedStaticMeshComponent* Steam = Visual(TEXT("SM_FacSteam"), FLinearColor::White, false);
		if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(Steam->GetMaterial(0)))
		{
			MID->SetScalarParameterValue(TEXT("SelfLit"), 0.5f);
			MID->SetScalarParameterValue(TEXT("Roughness"), 0.9f);
		}
		for (int32 i = 0; i < 7; ++i)
		{
			const float A = 2.f * PI * (i + R.FRandRange(-0.3f, 0.3f)) / 7.f;
			const float D = R.FRandRange(5000.f, 8000.f);
			const float S = R.FRandRange(1.0f, 1.5f);
			const FVector P(FMath::Cos(A) * D, FMath::Sin(A) * D, 0.f);
			Place(Chimney, P, FRotator::ZeroRotator, S);
			Place(Steam, P + FVector(0.f, 0.f, 2350.f * S), FRotator(0.f, R.FRandRange(0.f, 360.f), 0.f), S * 1.4f);
			Place(Steam, P + FVector(300.f, 200.f, 2350.f * S + 700.f), FRotator(0.f, R.FRandRange(0.f, 360.f), 0.f), S * 1.8f);
		}
	}
	for (int32 i = 0; i < 6; ++i)
	{
		const float A = 2.f * PI * (i + 0.5f) / 6.f;
		const float D = 3600.f + 400.f * (i % 2);
		const FVector P(FMath::Cos(A) * D, FMath::Sin(A) * D, 600.f);
		// Stand the gear up facing the arena (mesh lies flat; roll 90 stands it, yaw faces it inward).
		AddSpinner(TEXT("SM_FacWallGear"), P, FRotator(0.f, FMath::RadiansToDegrees(A) + 90.f, 90.f), 1.2f, (i % 2) ? 20.f : -20.f);
	}
	Scatter(TEXT("SM_FacCrate"), 14, 2900.f, 4200.f, 1.5f, 3.f, R);
	Scatter(TEXT("SM_FacBarrel"), 10, 2900.f, 4200.f, 1.5f, 2.5f, R);
	BuildClouds(12, 9000.f, 18000.f);

	FLook L;
	L.Sun = FRotator(-30.f, 70.f, 0.f);
	L.SunIntensity = 8.f;
	L.SunColor = FLinearColor(1.f, 0.83f, 0.62f);
	L.SkyIntensity = 1.9f;
	L.SkyLuminance = FLinearColor(1.8f, 1.5f, 1.3f);
	L.FogColor = Hex(0xffd6ad);
	L.FogDensity = 0.016f;
	L.Saturation = 1.1f;
	L.ExposureBias = 0.5f;
	BuildLighting(L);

	AddProbe(TEXT("gear platform top is 1 m"), 200.f, 100.f, 100.f);
	AddProbe(TEXT("gear ramp halfway is 0.5 m"), 680.f, 0.f, 50.f, true);
	AddProbe(TEXT("west gear ramp halfway"), -680.f, 0.f, 50.f, true);
	AddProbe(TEXT("NW platform top is 3 m"), -1700.f, 1600.f, 300.f);
	AddProbe(TEXT("catwalk is 3 m"), 0.f, 1850.f, 300.f);
	AddProbe(TEXT("NW ramp halfway is 1.5 m"), -1700.f, 1020.f, 150.f, true);
	AddTour(TEXT("01d_high"), FVector(-200.f, 1850.f, 395.f), FRotator(-14.f, -80.f, 0.f));
	AddTour(TEXT("01e_centre"), FVector(250.f, -250.f, 195.f), FRotator(4.f, 60.f, 0.f));
}
