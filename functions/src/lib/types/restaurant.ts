import { RestaurantInfoData } from "../../models/RestaurantInfo";

// Express extended request types
export interface RequestWithRestaurant extends Express.Request {
  restaurant?: RestaurantInfoData;
}
