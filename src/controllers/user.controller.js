import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/user.model.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import Jwt from "jsonwebtoken";

const generateAccessAndRefreshToken = async (userId) => {
  try {
    const user = await User.findById(userId);
    const accessToken = user.generateAccessToken()
    const refreshToken = user.generateRefreshToken()


    user.refreshToken = refreshToken
    await user.save({ validateBeforeSave: false })


    return { accessToken, refreshToken }

  } catch (error) {
    throw new ApiError(500, "Something went wrong while generating refreshing and accessing token");

  }
}

const registerUser = asyncHandler(async (req, res) => {

  //get user details from frontend
  //validation of that details
  //check already user exists : email,userName
  //get image files from user check for avatar
  //upload them to cloudinary ,avatar
  //create user object
  //remove password and refresh token from the response
  //check for user creation
  //return res

  const { userName, email, fullName, password } = req.body;
  console.log(req.body);

  if (
    [fullName, email, userName, password].some((field) => field?.trim() === "")
  ) {
    throw new ApiError(400, "All fields are required");
  }
  const existedUser = await User.findOne(
    { $or: [{ email }, { userName }] }
  )
  if (existedUser) {
    throw new ApiError(409, "User with userName and email already exists");
  }

  console.log(req.files);

  const avatarLocalPath = req.files?.avatar?.[0]?.path;
  const coverImageLocalPath = req.files?.coverImage?.[0]?.path;


  if (!avatarLocalPath) {
    throw new ApiError(400, "avatar file is required");
  }

  const avatar = await uploadOnCloudinary(avatarLocalPath);
  const coverImage = await uploadOnCloudinary(coverImageLocalPath);


  if (!avatar) {
    throw new ApiError(400, "avatar file is required");
  }


  const user = await User.create({
    fullName,
    avatar: avatar.url,
    userName: userName.toLowerCase(),
    password,
    coverImage: coverImage?.url || "",
    email
  })

  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken"
  )

  if (!createdUser) {
    throw new ApiError(500, "something went wrong while registering the user");
  }

  return res.status(201).json(
    new ApiResponse(200, createdUser, "user created successfully")
  )

})

const loginUser = asyncHandler(async (req, res) => {
  //collect data from user
  //validate that data 
  //find the user
  //check passsword correct or not ,if not send error
  //access and refresh token
  //send cookie

  const { email, userName, password } = req.body;

  if (!(userName || email)) {
    throw new ApiError(400, "userName or email is required")
  }

  const user = await User.findOne({
    $or: [{ userName }, { email }]
  })

  if (!user) throw new ApiError(404, "user doesn't exists");

  const isPasswordCorrect = await user.isPasswordCorrect(password);

  if (!isPasswordCorrect) throw new ApiError(401, "Invalid user credentials");

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user._id);

  const loggedInUser = await User.findById(user._Id).select("-password -refreshToken");

  const options = {
    httpOnly: true,
    secure: true
  }

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(
        200, {
        user: loggedInUser, accessToken, refreshToken
      },
        "user loggedin successfully"
      )
    )

})

const logOutUser = asyncHandler(async (req, res) => {
  //check whether the user is loggedin or not
  //if logged then logout


  await User.findByIdAndUpdate(req.user._id,
    {
      $set: { refreshToken: undefined }
    },
    {
      new: true
    }
  )

  const options = {
    httpOnly: true,
    secure: true
  }

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User loggedout"))


})

const refreshAccessToken = async () => {
  const incomingRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken

  if (!incomingRefreshToken) throw new ApiError(401, "unauthorized request");

  try {
    const decodedToken = Jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET)

    const user = await User.findById(decodedToken?._id)
    if (!user) throw new ApiError(401, "Invalid refresh token");

    if (incomingRefreshToken !== user?.refreshToken) throw new ApiError(401, "Refresh token is expired or used");

    const options = {
      httpOnly: true,
      secure: true
    }

    const { accessToken, newRefreshToken } = await generateAccessAndRefreshToken(user._id);

    return res
      .status(200)
      .cookie("accessToken", accessToken, options)
      .cookie("refreshToken", newRefreshToken, options)
      .json(
        new ApiResponse(
          200,
          { accessToken, refreshToken: newRefreshToken },
          "access Token Refreshed"
        )
      )
  } catch (error) {
    throw new ApiError(400, error?.message || "Invalid refresh token")
  }


}

const changeCurrentPassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;


  const user = await User.findById(req.user?._id);

  const isPasswordCorrect = await user.isPasswordCorrect(oldPassword);

  if (!isPasswordCorrect) throw new ApiError(400, "invalid password")

  user.password = newPassword;
  await user.save({ validateBeforeSave: false })

  return res
    .status(200)
    .json(
      new ApiResponse(200, {}, "password changed successfully")
    )

})

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(200, req.user, "current user fetched successfully")
})

const updateAccountDetails = asyncHandler(async (req, res) => {
  const { fullName, email } = req.body;

  if (!(fullName || email)) {
    throw new ApiError(400, "All fields are required")
  }

  const user = User.findByIdAndUpdate(req.user?._id,
    {
      $set: {
        fullName,
        email: email,
      }
    },
    { new: true }).select("-password")

  return res
  .status(200)
  .json(
    new ApiResponse(
      200,
      user,
      "Account details updated successfully"
    )
  )
})

const updateUserAvatar = asyncHandler(async (req,res) => {
  const avatarLocalPath = req.file?.path

  if(!avatarLocalPath) {
    throw new ApiError(400, "Avatar file is missing");
  }
    const avatar = await uploadOnCloudinary(avatarLocalPath)

    if(!avatar.url) throw new ApiError(400, "Error while uploading avatar");

    const user = await User.findByIdAndUpdate(req.user?._id,
      {
        $set : {
          avatar : avatar.url
        }
      },
      {new : true}
    ).select("-password")
    
    return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        user,
        "avatar updated successfully"
      )
    )
  })

const updateUserCoverImage = asyncHandler(async (req,res) => {
  const coverImageLocalPath = req.file?.path

  if(!coverImageLocalPath) {
    throw new ApiError(400, "coverImage file is missing");
  }
    const coverImage = await uploadOnCloudinary(coverImageLocalPath)

    if(!coverImage.url) throw new ApiError(400, "Error while uploading coverImage");

    const user = await User.findByIdAndUpdate(req.user?._id,
      {
        $set : {
          coverImage : coverImage.url
        }
      },
      {new : true}
    ).select("-password")

    return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        user,
        "coverImage updated successfully"
      )
    )
    
  })

const getUserChannelProfile = asyncHandler(async (req,res) => {
  const {userName} = req.params;

  if(!userName?.trim()) throw new ApiError(400, "username is misssing");

  const channel = await User.aggregate([
    {
      $match: {
        userName: userName?.toLowerCase()
      }
    },
    {
      $lookup: {
        from: "subscriptions",
        localField: "_id",
        foreignField: "channel",
        as: "subscribers"
      }
    },
    {
      $lookup: {
        from: "subscriptions",
        localField: "_id",
        foreignField: "subscriber",
        as: "subscribedTo"
      }
    },
    {
      $addFields: {
        subscribersCount: {
          $size: "$subscribers"
        },
        channelSubscribedToCount: {
          $size: "$subscribedTo"
        },
        isSubscribed: {
          $cond: {
            if: {$in: [req.user?._id, "$subscribers.subscriber"]},
            then: true,
            else: false
          }
        }
      }
    },
    {
      $project: {
        fullName: 1,
        userName: 1,
        subscribersCount: 1,
        channelSubscribedToCount: 1,
        isSubscribed: 1,
        avatar: 1,
        coverImage: 1,
        email: 1
      }
    }
  ])
  console.log(channel);

  if(!channel?.length) {
    throw new ApiError(404, "channel does not exists");
  }
  return res
  .status(200)
  .json(
    new ApiResponse(
      200,
      channel[0],
      "User Channel fetched successfully"
    )
  )

})

export {
  registerUser,
  loginUser,
  logOutUser,
  refreshAccessToken,
  changeCurrentPassword,
  getCurrentUser,
  updateAccountDetails,
  updateUserAvatar,
  updateUserCoverImage,
  getUserChannelProfile
};