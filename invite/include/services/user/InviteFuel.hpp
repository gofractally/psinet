#pragma once

#include <services/system/VirtualServer.hpp>

namespace UserService::InviteNs
{
   // The SDK defines the kind and reserve tag. Transact selects the
   // actual trustee, which is Fuel on Psinet.
   inline TokensAddress fuelAddressFor(psibase::AccountNumber billing,
                                       psibase::AccountNumber owner,
                                       std::string_view       reserve = {})
   {
      auto address    = SystemService::VirtualServer::fuelAddress(owner, reserve);
      address.trustee = billing;
      return address;
   }
}  // namespace UserService::InviteNs
