#pragma once

// WHAT THE INVITE SERVICE ASKS OF THE SERVICE THAT BILLS, AND WHERE THAT
// SERVICE HOLDS FUEL.
//
// No account is named here. The account asked is the one `transact` answers
// at run time (`Transact::getBillingService`); where it answers the null
// account nothing of this is asked and nothing is paid. On psinet that
// account is `fuel` (this repository's folder `fuel`).
//
// What `transact` itself calls a billing service by is the base's billing
// interface (services/system/BillingInterface.hpp). This header states what
// the invite service asks beyond it, so that the invite service builds
// without the billing service's source:
//
//   - the calls it makes and the answers it reads (`BillingAsked`);
//   - the two escrow kinds and the tag by which the billing service holds
//     an account's fuel and a named reserve of it (`fuelAddress`).
//
// The billing service answers these calls with these arguments and answers,
// member for member in this order: an answer is read as the bytes the
// service packed. The rules themselves are the billing service's
// (fuel/service/src: the actions of these names; `fuel_address` and
// `res_sub_tag` for the address). This file is the C++ caller's statement
// of them and goes with the C++ invite service.

#include <cstddef>
#include <cstdint>
#include <optional>
#include <string_view>

#include <psibase/AccountNumber.hpp>
#include <psibase/crypto.hpp>
#include <psio/reflect.hpp>
#include <services/user/tokenTypes.hpp>

namespace UserService
{
   namespace InviteNs
   {
      namespace AsksBilling
      {
         /// The calls made to the service that bills
         struct BillingAsked
         {
            /// Whether billing has been enabled
            bool is_billing_enabled();

            /// The `tokens` token resources are billed in: what an invite is
            /// paid for in. Nothing while the service bills in none.
            std::optional<std::uint32_t> get_billing_token();

            /// What a resource buffer of the usual size costs now: a new
            /// account's fuel, for an invite that names none
            UserService::Quantity std_buffer_cost();

            /// What `bytes` of network use cost now
            UserService::Quantity get_net_cost(std::uint64_t bytes);

            /// What `ns` nanoseconds of computing cost now
            UserService::Quantity get_cpu_cost(std::uint64_t ns);

            /// What `bytes` of storage cost now
            UserService::Quantity get_disk_cost(std::uint64_t bytes);

            /// Records who invited `account`. Taken from the invite service
            /// alone, once for a new account.
            void set_inviter(psibase::AccountNumber account, psibase::AccountNumber inviter);
         };
         PSIO_REFLECT(BillingAsked,
                      method(is_billing_enabled),
                      method(get_billing_token),
                      method(std_buffer_cost),
                      method(get_net_cost, bytes),
                      method(get_cpu_cost, ns),
                      method(get_disk_cost, bytes),
                      method(set_inviter, account, inviter))

         /// The escrow kind, of the billing service's own, of an account's
         /// fuel: what it has prepaid for resources
         inline constexpr UserService::TokensKind kindFuel = UserService::TokensKind::own(15);

         /// The escrow kind of a named reserve of fuel
         inline constexpr UserService::TokensKind kindReserve = UserService::TokensKind::own(16);

         /// The tag of the named reserve `name`: the first 8 bytes of the
         /// sha-256 of the name as a little-endian number; 1 where that is 0
         /// (the token service reads 0 as "no tag")
         inline UserService::TokensTag reserveTag(std::string_view name)
         {
            auto          hash  = psibase::sha256(name.data(), name.size());
            std::uint64_t value = 0;
            for (std::size_t i = 0; i < 8; ++i)
               value |= static_cast<std::uint64_t>(static_cast<std::uint8_t>(hash[i])) << (8 * i);
            return UserService::TokensTag{value == 0 ? 1 : value};
         }

         /// Where the account `billing` holds the fuel of `account`; with a
         /// `reserve`, the reserve of that name
         inline UserService::TokensAddress fuelAddress(psibase::AccountNumber billing,
                                                        psibase::AccountNumber account,
                                                        std::string_view       reserve = {})
         {
            if (reserve.empty())
               return UserService::TokensAddress::held(billing, account, kindFuel);
            return UserService::TokensAddress::tagged(billing, account, kindReserve,
                                                      reserveTag(reserve));
         }
      }  // namespace AsksBilling
   }  // namespace InviteNs
}  // namespace UserService
